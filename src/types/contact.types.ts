import { Prisma } from '@prisma/client';

export interface ContactRow {
  id: number;
  phoneNumber: string | null;
  email: string | null;
  linkedId: number | null;
  linkPrecedence: 'primary' | 'secondary';
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface IdentifyRequest {
  email?: string;
  phoneNumber?: string;
}

export interface IdentifyResponse {
  contact: {
    primaryContactId: number;
    emails: string[];
    phoneNumbers: string[];
    secondaryContactIds: number[];
  };
}

export interface IContactRepository {
  findById(id: number, tx?: any): Promise<ContactRow | null>;
  findByEmailOrPhone(email: string | null, phoneNumber: string | null, tx?: any): Promise<ContactRow[]>;
  findAllByRoot(primaryId: number, tx?: any): Promise<ContactRow[]>;
  createContact(data: { email: string | null; phoneNumber: string | null; linkPrecedence: 'primary' | 'secondary'; linkedId: number | null }, tx?: any): Promise<ContactRow>;
  updateLinkPrecedence(id: number, linkedId: number, tx?: any): Promise<ContactRow>;
  repointSecondaries(oldPrimaryId: number, newPrimaryId: number, tx?: any): Promise<Prisma.BatchPayload>;
  transaction<T>(fn: (tx: any) => Promise<T>): Promise<T>;
}
