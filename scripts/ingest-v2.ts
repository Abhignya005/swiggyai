import { seedIngredientKnowledgeGraph } from "../src/lib/policy/ingredient-graph";
import { seedDishNutrition } from "../src/lib/commerce/nutrition";
import { ingestCatalogEmbeddings } from "../src/lib/rag/hybrid";
import { trainSyntheticEtaModel } from "../src/lib/ml/eta-predictor";

async function main() {
  console.log("1/4 Seeding Ingredient Knowledge Graph...");
  const kg = await seedIngredientKnowledgeGraph();
  console.log("  KG:", JSON.stringify(kg));

  console.log("2/4 Seeding Dish Nutrition Metadata (10% intentionally UNKNOWN)...");
  const nut = await seedDishNutrition();
  console.log("  Nutrition:", JSON.stringify(nut));

  console.log("3/4 Ingesting Hybrid RAG Catalog Embeddings (sanitized only)...");
  const rag = await ingestCatalogEmbeddings();
  console.log("  RAG:", JSON.stringify(rag));

  console.log("4/4 Training Synthetic ETA Regression Model (70/15/15 split)...");
  const ml = await trainSyntheticEtaModel();
  console.log("  ML ETA:", JSON.stringify(ml));

  console.log("✅ Twiggy Genie 2.0 ingestion complete!");
}

main().catch((err) => {
  console.error("V2 ingestion failed:", err);
  process.exit(1);
});

