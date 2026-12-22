import { seedDatabase } from "../src/lib/db/seed";

async function main() {
  const summary = await seedDatabase();
  console.log("Seed complete:", JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});

