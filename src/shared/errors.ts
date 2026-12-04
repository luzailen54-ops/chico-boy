export class AccessError extends Error {
  constructor(public status: 401 | 403, message: string) { super(message); }
}
