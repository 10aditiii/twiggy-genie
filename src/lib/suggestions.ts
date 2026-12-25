// Chat starters that fit the time of day in India (IST), e.g. breakfast ideas at 8 AM, dinner at 8 PM.
export type Meal = "breakfast" | "lunch" | "snacks" | "dinner" | "late_night";

export function istMinutes(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  return Number(parts.find((p) => p.type === "hour")!.value) * 60 + Number(parts.find((p) => p.type === "minute")!.value);
}

export function mealFor(now: Date = new Date()): Meal {
  const m = istMinutes(now);
  if (m >= 6 * 60 && m < 11 * 60) return "breakfast";
  if (m >= 11 * 60 && m < 15 * 60 + 30) return "lunch";
  if (m >= 15 * 60 + 30 && m < 18 * 60 + 30) return "snacks";
  if (m >= 18 * 60 + 30 && m < 23 * 60) return "dinner";
  return "late_night";
}

const BY_MEAL: Record<Meal, { label: string; starters: string[] }> = {
  breakfast: { label: "Good morning! Breakfast ideas", starters: ["A quick South Indian breakfast under ₹200", "Idli or dosa that arrives in 30 minutes", "Something light and healthy for breakfast"] },
  lunch: { label: "Lunch time", starters: ["A light lunch, nothing too heavy", "Biryani for two", "A filling lunch under ₹300"] },
  snacks: { label: "Evening snack time", starters: ["Street food snack under ₹150", "Something sweet under ₹150", "Chai-time snack that arrives fast"] },
  dinner: { label: "Dinner ideas", starters: ["Something spicy under ₹300 that arrives in 30 minutes", "North Indian dinner for two", "Kuch teekha chahiye 300 ke andar"] },
  late_night: { label: "Late-night cravings", starters: ["A late-night dessert", "Something quick that's still open", "Light food, arrives in 30 minutes"] },
};

export function suggestionsFor(now: Date = new Date()) {
  const meal = mealFor(now);
  return { meal, label: BY_MEAL[meal].label, starters: [...BY_MEAL[meal].starters, "Order my usual"] };
}
