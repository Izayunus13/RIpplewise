// Typed, zod-validated converters for the client SDK. Reads: Timestamps → epoch ms, then schema check.
import { Timestamp, type DocumentData, type FirestoreDataConverter, type QueryDocumentSnapshot, type SnapshotOptions } from 'firebase/firestore';
import type { z } from 'zod';
import { parseDoc } from './schema';

/** epoch-ms instant fields → Timestamp, undefined fields dropped (Firestore rejects undefined). */
export function toStore(data: Record<string, unknown>, instantFields: readonly string[]): DocumentData {
  return Object.fromEntries(
    Object.entries(data)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, instantFields.includes(k) && typeof v === 'number' ? Timestamp.fromMillis(v) : v]),
  );
}

export function converter<T extends object>(schema: z.ZodType<T>, instantFields: readonly string[] = []): FirestoreDataConverter<T & { id: string }> {
  return {
    toFirestore: (model) => {
      const { id: _id, ...rest } = model as Record<string, unknown>;
      void _id;
      return toStore(rest, instantFields);
    },
    fromFirestore: (snap: QueryDocumentSnapshot, options?: SnapshotOptions) => ({
      // 'estimate' so a pending serverTimestamp() (offline write) still reads as a valid instant.
      ...parseDoc(schema, snap.data({ ...options, serverTimestamps: 'estimate' }), snap.ref.path),
      id: snap.id,
    }),
  };
}
