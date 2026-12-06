export type Lesson = [string, string];
export type Quiz = [string, string[]]; // options: correct answer FIRST; shuffled when loaded
export type Seed = { slug: string; title: string; cat: string; level: "beginner" | "intermediate" | "advanced" | "all"; pass?: number; summary: string; outcomes: string[]; skills: string[]; lessons: Lesson[]; quiz: Quiz[] };
export const c = (slug: string, title: string, cat: string, level: Seed["level"], summary: string, outcomes: string[], skills: string[], lessons: Lesson[], quiz: Quiz[], pass?: number): Seed => ({ slug, title, cat, level, summary, outcomes, skills, lessons, quiz, pass });
