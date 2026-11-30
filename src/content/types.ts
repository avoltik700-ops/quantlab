export interface QuizQ {
  q: string;
  options: string[];
  answer: number;
  explain: string;
}

export interface Exercise {
  prompt: string;
  answer: number;
  tolerance: number;
  unit?: string;
  solution: string;
}

export type VizId =
  | "orderbook" | "indicators" | "compounding" | "ev" | "distribution" | "correlation" | "sampling"
  | "randomwalk" | "acf" | "trendrange" | "logreturns" | "garch" | "gradient" | "costs" | "overfit";

export interface Lesson {
  id: string;
  level: number;
  topic: string;
  title: string;
  minutes: number;
  simple: string[];
  advanced: string[];
  example: string;
  viz?: VizId;
  code?: string;
  exercise?: Exercise;
  quiz: QuizQ[];
  mistakes: string[];
  takeaways: string[];
  links?: { label: string; href: string }[];
}

export interface Level {
  n: number;
  title: string;
  subtitle: string;
  topic: string;
}
