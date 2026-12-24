export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length === 0) {
    throw new Error(
      'JWT_SECRET is not set. The server refuses to start with a default JWT secret. ' +
        'Set the JWT_SECRET environment variable before starting the API.',
    );
  }
  return secret;
}
