// Joins class names, dropping empty ones.
import clsx, { type ClassValue } from "clsx";
export const cn = (...v: ClassValue[]) => clsx(v);
