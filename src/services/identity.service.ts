import { ContactRow, IContactRepository, IdentifyResponse } from '../types/contact.types';

export class IdentityService {
  constructor(private repo: IContactRepository) {}

  /**
   * Resolve root primary contact by walking the linkedId chain.
   * Uses a local cache and handles visited nodes to prevent circular loops.
   */
  private async resolveRoot(
    contact: ContactRow,
    cache: Map<number, ContactRow>,
    tx?: any
  ): Promise<ContactRow> {
    let current = contact;
    const visited = new Set<number>();

    while (current.linkPrecedence === 'secondary' && current.linkedId !== null) {
      if (visited.has(current.id)) {
        break;
      }
      visited.add(current.id);

      if (cache.has(current.linkedId)) {
        current = cache.get(current.linkedId)!;
        continue;
      }

      const parent = await this.repo.findById(current.linkedId, tx);
      if (!parent) {
        break;
      }

      cache.set(parent.id, parent);
      current = parent;
    }

    return current;
  }

  /**
   * Main identity reconciliation algorithm.
   */
  async identify(email: string | null, phoneNumber: string | null): Promise<IdentifyResponse> {
    // 1. Find all initial matches matching either email or phone (ignoring soft-deleted contacts)
    const matches = await this.repo.findByEmailOrPhone(email, phoneNumber);

    // No matches found -> create a new primary contact
    if (matches.length === 0) {
      const newPrimary = await this.repo.createContact({
        email,
        phoneNumber,
        linkPrecedence: 'primary',
        linkedId: null,
      });
      return this.buildResponse(newPrimary, []);
    }

    // 2. Resolve roots for all matching contacts
    const cache = new Map<number, ContactRow>();
    for (const m of matches) {
      cache.set(m.id, m);
    }

    const resolvedRoots: ContactRow[] = [];
    for (const m of matches) {
      const r = await this.resolveRoot(m, cache);
      resolvedRoots.push(r);
    }

    // Deduplicate resolved roots by id
    const rootMap = new Map<number, ContactRow>();
    for (const r of resolvedRoots) {
      rootMap.set(r.id, r);
    }
    const roots = Array.from(rootMap.values());

    let primary: ContactRow;

    // 3. Handle Merge: If there are multiple different roots, merge them
    if (roots.length > 1) {
      // Sort by createdAt ascending (oldest becomes the true primary)
      roots.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      const truePrimary = roots[0];
      const otherRoots = roots.slice(1);

      // Perform updates inside a transaction as required by System Design and PRD.
      // This merges separate primary identities under the oldest root primary.
      await this.repo.transaction(async (tx) => {
        for (const other of otherRoots) {
          // Demote the other root to secondary and point it to the true primary
          await this.repo.updateLinkPrecedence(other.id, truePrimary.id, tx);
          // Re-point all of that other root's secondaries to the true primary
          await this.repo.repointSecondaries(other.id, truePrimary.id, tx);
        }
      });

      primary = truePrimary;
    } else {
      primary = roots[0];
    }

    // 4. Fetch the entire consolidated group (primary + all secondaries)
    let allLinked = await this.repo.findAllByRoot(primary.id);

    // 5. Check if the incoming request contains any new information
    const emailsInDb = new Set(allLinked.map(c => c.email).filter(Boolean));
    const phonesInDb = new Set(allLinked.map(c => c.phoneNumber).filter(Boolean));

    const emailKnown = email ? emailsInDb.has(email) : true;
    const phoneKnown = phoneNumber ? phonesInDb.has(phoneNumber) : true;

    const hasNewInfo = (email && !emailKnown) || (phoneNumber && !phoneKnown);

    if (hasNewInfo) {
      // Insert new secondary contact linked to the root primary
      const newSecondary = await this.repo.createContact({
        email,
        phoneNumber,
        linkPrecedence: 'secondary',
        linkedId: primary.id,
      });
      // Refresh the consolidated list to include the new secondary
      allLinked = await this.repo.findAllByRoot(primary.id);
    }

    return this.buildResponse(primary, allLinked);
  }

  /**
   * Builds response ensuring that the primary contact's values are first,
   * followed by secondaries in creation order, with all values deduped and nulls removed.
   */
  private buildResponse(primary: ContactRow, allLinked: ContactRow[]): IdentifyResponse {
    const emails: string[] = [];
    const phoneNumbers: string[] = [];

    // Add primary contact's own values first
    if (primary.email) {
      emails.push(primary.email);
    }
    if (primary.phoneNumber) {
      phoneNumbers.push(primary.phoneNumber);
    }

    // Filter secondaries, sort by creation order (createdAt)
    const secondaries = allLinked
      .filter(c => c.linkPrecedence === 'secondary')
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    for (const sec of secondaries) {
      if (sec.email && !emails.includes(sec.email)) {
        emails.push(sec.email);
      }
      if (sec.phoneNumber && !phoneNumbers.includes(sec.phoneNumber)) {
        phoneNumbers.push(sec.phoneNumber);
      }
    }

    const secondaryContactIds = secondaries.map(c => c.id);

    return {
      contact: {
        primaryContactId: primary.id,
        emails,
        phoneNumbers,
        secondaryContactIds,
      },
    };
  }
}
