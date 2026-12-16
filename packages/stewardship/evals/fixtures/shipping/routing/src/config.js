// Where this service is running. Nothing to do with the domain.
export const stage = process.env.STAGE ?? "dev";
export const candidateLimit = stage === "prod" ? 20 : 5;
