// What a component does inside a character — names and colours used wherever
// a breakdown is shown (etymology cards, the hanzi guide, radical and build modes).
import type { ComponentRole } from "../../shared/schemas";

export const ROLE_NAME: Record<ComponentRole, string> = {
  semantic: "meaning",
  phonetic: "sound",
  iconic: "picture",
  form: "form",
};

export const ROLE_COLOR: Record<ComponentRole, string> = {
  semantic: "text-green",
  phonetic: "text-blue",
  iconic: "text-gold",
  form: "text-muted",
};

export const isRole = (s: string | null | undefined): s is ComponentRole =>
  s === "semantic" || s === "phonetic" || s === "iconic" || s === "form";
