import { Prisma } from '@prisma/client';
import prisma from '../db/prisma';
import { ContactRow, IContactRepository } from '../types/contact.types';

export class ContactRepository implements IContactRepository {
  private getClient(tx?: any) {
    return tx || prisma;
  }

  async findById(id: number, tx?: any): Promise<ContactRow | null> {
    const contact = await this.getClient(tx).contact.findUnique({
      where: { id }
    });
    return contact as ContactRow | null;
  }

  async findByEmailOrPhone(email: string | null, phoneNumber: string | null, tx?: any): Promise<ContactRow[]> {
    if (!email && !phoneNumber) return [];
    
    const conditions: Prisma.ContactWhereInput[] = [];
    if (email) conditions.push({ email });
    if (phoneNumber) conditions.push({ phoneNumber });

    const contacts = await this.getClient(tx).contact.findMany({
      where: {
        AND: [
          { OR: conditions },
          { deletedAt: null }
        ]
      }
    });

    return contacts as ContactRow[];
  }

  async findAllByRoot(primaryId: number, tx?: any): Promise<ContactRow[]> {
    const contacts = await this.getClient(tx).contact.findMany({
      where: {
        OR: [
          { id: primaryId },
          { linkedId: primaryId }
        ],
        deletedAt: null
      },
      orderBy: {
        createdAt: 'asc'
      }
    });

    return contacts as ContactRow[];
  }

  async createContact(data: { email: string | null; phoneNumber: string | null; linkPrecedence: 'primary' | 'secondary'; linkedId: number | null }, tx?: any): Promise<ContactRow> {
    const contact = await this.getClient(tx).contact.create({
      data: {
        email: data.email,
        phoneNumber: data.phoneNumber,
        linkPrecedence: data.linkPrecedence,
        linkedId: data.linkedId
      }
    });

    return contact as ContactRow;
  }

  async updateLinkPrecedence(id: number, linkedId: number, tx?: any): Promise<ContactRow> {
    const contact = await this.getClient(tx).contact.update({
      where: { id },
      data: {
        linkPrecedence: 'secondary',
        linkedId,
        updatedAt: new Date()
      }
    });

    return contact as ContactRow;
  }

  async repointSecondaries(oldPrimaryId: number, newPrimaryId: number, tx?: any): Promise<Prisma.BatchPayload> {
    return await this.getClient(tx).contact.updateMany({
      where: {
        linkedId: oldPrimaryId,
        deletedAt: null
      },
      data: {
        linkedId: newPrimaryId,
        updatedAt: new Date()
      }
    });
  }

  async transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
    return await prisma.$transaction(fn);
  }
}
