import "dotenv/config";

const LOCAL_DATABASE_HOSTS = ["localhost", "127.0.0.1", "db.localtest.me"];

const host = URL.parse(process.env.DATABASE_URL ?? "")?.hostname ?? "";
if (!LOCAL_DATABASE_HOSTS.includes(host)) {
  throw new Error(
    `Database tests only run against a local database, not "${host}"`,
  );
}
