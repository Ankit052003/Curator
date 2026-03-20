import "dotenv/config";
import app from "./app";
import { connectPrisma } from "./prisma/client";

const PORT = Number(process.env.PORT) || 5000;

const formatDatabaseTarget = (url: string): string => {
  try {
    const parsed = new URL(url);
    const port =
      parsed.port.length > 0 ? `:${parsed.port}` : "";
    return `${parsed.hostname}${port}`;
  } catch {
    return "configured database target";
  }
};

const startServer = async () => {
  app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });

  try {
    const connectionInfo = await connectPrisma();
    if (connectionInfo.activeUrl) {
      console.log(
        `Database connected via ${formatDatabaseTarget(connectionInfo.activeUrl)}`
      );
    }
  } catch (err) {
    console.error(
      "Database is currently unreachable. API started, but database-backed routes may fail until connectivity is restored.",
      err
    );
  }
};

void startServer();
