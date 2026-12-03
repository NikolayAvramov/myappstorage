export type Project = {
  _id: string; name: string; slug: string; databaseName: string;
  description?: string; createdAt: string;
};
export type CollectionField = { name: string; type: string; required: boolean };
export type Collection = { _id: string; name: string; fields: CollectionField[] };
export type DocumentRecord = { _id: string; [key: string]: unknown };
