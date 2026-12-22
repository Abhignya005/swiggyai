/**
 * Maps real menu dishes, restaurants, and categories deterministically to our
 * locally stored original editorial food photography under /public/images/*.jpg.
 * Representative photography is clearly labeled where applicable.
 */
export interface FoodCategoryMeta {
  id: string;
  label: string;
  image: string;
  filterDiet?: string;
  filterQuery: string;
  alt: string;
}

export const FOOD_CATEGORIES: FoodCategoryMeta[] = [
  { id: "biryani", label: "Biryani", image: "/images/hero-biryani.jpg", filterQuery: "Biryani", alt: "Hyderabadi saffron dum biryani bowl" },
  { id: "jain", label: "Jain", image: "/images/cat-jain.jpg", filterDiet: "JAIN", filterQuery: "", alt: "Sattvic Jain meal platter with pulao and dal" },
  { id: "paneer", label: "North Indian", image: "/images/cat-paneer.jpg", filterQuery: "North Indian", alt: "Creamy paneer butter masala curry bowl" },
  { id: "dosa", label: "South Indian", image: "/images/cat-dosa.jpg", filterQuery: "South Indian", alt: "Crispy golden masala dosa with chutneys" },
  { id: "pizza", label: "Pizza", image: "/images/cat-pizza.jpg", filterQuery: "Italian", alt: "Wood-fired Margherita sourdough pizza" },
  { id: "healthy", label: "Healthy", image: "/images/cat-healthy.jpg", filterDiet: "VEGAN", filterQuery: "", alt: "Vegan quinoa Buddha bowl with avocado" },
  { id: "thai", label: "Thai", image: "/images/cat-thai.jpg", filterQuery: "Thai", alt: "Vegan Thai green curry with tofu" },
  { id: "chinese", label: "Chinese", image: "/images/cat-chinese.jpg", filterQuery: "Chinese", alt: "Wok-tossed Hakka noodles" },
  { id: "coastal", label: "Coastal", image: "/images/cat-coastal.jpg", filterQuery: "Coastal", alt: "Spicy Goan coastal curry" },
  { id: "dessert", label: "Desserts", image: "/images/cat-dessert.jpg", filterQuery: "Dessert", alt: "Warm golden gulab jamun dessert" },
  { id: "drinks", label: "Beverages", image: "/images/cat-drinks.jpg", filterQuery: "lassi", alt: "Alphonso mango lassi in crystal glass" },
];

export function getDishImage(name: string, category = ""): string {
  const hay = `${name} ${category}`.toLowerCase();
  if (/platter|feast|bucket|party/i.test(hay)) return "/images/cat-platter.jpg";
  if (/biryani|pulao/i.test(hay)) return "/images/hero-biryani.jpg";
  if (/dosa|idli|chilla|sambar|south/i.test(hay)) return "/images/cat-dosa.jpg";
  if (/pizza|pasta|margherita|alfredo|italian/i.test(hay)) return "/images/cat-pizza.jpg";
  if (/thai|green curry|satay|pad thai/i.test(hay)) return "/images/cat-thai.jpg";
  if (/noodle|hakka|teriyaki|fried rice|chilli|chinese|asian/i.test(hay)) return "/images/cat-chinese.jpg";
  if (/prawn|shrimp|fish|crab|coastal|goan|malabar|seafood/i.test(hay)) return "/images/cat-coastal.jpg";
  if (/lassi|juice|shake|beverage|drink/i.test(hay)) return "/images/cat-drinks.jpg";
  if (/gulab|jamun|dessert|sweet|kulfi|cake|ice cream/i.test(hay)) return "/images/cat-dessert.jpg";
  if (/buddha|salad|quinoa|vegan|healthy|bowl/i.test(hay)) return "/images/cat-healthy.jpg";
  if (/jain|sattvic|khichdi|dal tadka/i.test(hay)) return "/images/cat-jain.jpg";
  return "/images/cat-paneer.jpg";
}

export function getRestaurantImage(cuisines: string[] = [], isJainFriendly = false): string {
  if (isJainFriendly) return "/images/cat-jain.jpg";
  const hay = cuisines.join(" ").toLowerCase();
  if (/biryani|hyderabadi|awadhi/i.test(hay)) return "/images/hero-biryani.jpg";
  if (/south|dosa|udupi|chettinad/i.test(hay)) return "/images/cat-dosa.jpg";
  if (/italian|pizza|pasta/i.test(hay)) return "/images/cat-pizza.jpg";
  if (/thai/i.test(hay)) return "/images/cat-thai.jpg";
  if (/chinese|korean|asian/i.test(hay)) return "/images/cat-chinese.jpg";
  if (/coastal|seafood|goan|malabar/i.test(hay)) return "/images/cat-coastal.jpg";
  if (/vegan|healthy|salad/i.test(hay)) return "/images/cat-healthy.jpg";
  if (/dessert|bakery|chaat|street/i.test(hay)) return "/images/cat-dessert.jpg";
  return "/images/cat-paneer.jpg";
}
