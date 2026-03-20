import { PrismaClient } from "@prisma/client";

type PrismaConnectionInfo = {
  activeUrl?: string;
  attemptedUrls: string[];
};

const cleanEnvUrl = (value: string | undefined): string | undefined => {
  if (!value) {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const getConfiguredUrls = (): string[] => {
  const urls = [
    cleanEnvUrl(process.env.DATABASE_URL),
    cleanEnvUrl(process.env.DIRECT_URL),
  ].filter((url): url is string => Boolean(url));

  return [...new Set(urls)];
};

const createClient = (url?: string): PrismaClient => {
  if (!url) {
    return new PrismaClient();
  }

  return new PrismaClient({
    datasources: {
      db: { url },
    },
  });
};

let prismaClient = createClient(getConfiguredUrls()[0]);

// Keep a stable export while still allowing runtime client swap on connection fallback.
const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const value = Reflect.get(
      prismaClient as unknown as object,
      prop,
      receiver
    );
    return typeof value === "function"
      ? value.bind(prismaClient)
      : value;
  },
}) as PrismaClient;

export const connectPrisma = async (): Promise<PrismaConnectionInfo> => {
  const candidateUrls = getConfiguredUrls();
  const attemptedUrls: string[] = [];
  let lastError: unknown;

  if (candidateUrls.length === 0) {
    await prismaClient.$connect();
    return { attemptedUrls };
  }

  for (const url of candidateUrls) {
    const candidateClient = createClient(url);
    attemptedUrls.push(url);

    try {
      await candidateClient.$connect();
      await prismaClient.$disconnect().catch(() => undefined);
      prismaClient = candidateClient;
      return { activeUrl: url, attemptedUrls };
    } catch (error) {
      lastError = error;
      await candidateClient.$disconnect().catch(() => undefined);
    }
  }

  if (lastError instanceof Error) {
    throw lastError;
  }

  throw new Error("Failed to connect to the configured database URLs");
};

export default prisma;
