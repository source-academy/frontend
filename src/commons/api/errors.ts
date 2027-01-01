/** The backend answered and refused. */
export class ApiError extends Error {
  constructor(readonly response: Response) {
    super(`${response.status} ${response.statusText}`);
    this.name = 'ApiError';
  }

  get status() {
    return this.response.status;
  }
}

/** The backend could not be reached. */
export class NetworkError extends Error {
  constructor(cause?: unknown) {
    super('Could not reach the backend', { cause });
    this.name = 'NetworkError';
  }
}

/** The session could not be renewed. The user has already been told. */
export class SessionExpiredError extends Error {
  constructor() {
    super('The session has expired');
    this.name = 'SessionExpiredError';
  }
}
