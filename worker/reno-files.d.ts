/**
 * Types for the parts of the worker the app's tests import (src/data/__tests__/apiWorker.test.ts).
 * The worker itself stays plain JavaScript, so it can be pasted into the Cloudflare dashboard.
 */
export interface WorkerOptionEntry {
  id: string;
  label: string;
  archived?: boolean;
}

export const API_SCOPES: readonly string[];
export const OPTION_LABELS: Record<string, string[]>;
export function slugify(label: string): string;
export function normalizeOptions(stored: unknown): Record<string, WorkerOptionEntry[]>;
export function resolveOption(entries: readonly WorkerOptionEntry[], value: unknown, field: string): string | undefined;

declare const worker: { fetch(request: Request, env: Record<string, unknown>, ctx?: unknown): Promise<Response> };
export default worker;

export const MODEL_VARIANTS: readonly string[];
export function proposalDocId(variant: string): string;
export function proposalText(source: unknown, variant: string): { text: string; version: string };

export interface WorkerFurnitureType {
  type: string;
  label: string;
  group: string;
  w: number;
  d: number;
  h: number;
  z?: number;
}
export interface WorkerFurnitureItem {
  type: string;
  modelId?: string;
  name?: string;
  floor: 'KG' | 'EG' | 'OG' | 'GAR';
  x: number;
  y: number;
  z: number;
  rot: number;
  w: number;
  d: number;
  h: number;
}
export interface WorkerFurnitureRoom {
  id: string;
  name: string;
  floor: string;
  rects: [number, number, number, number][];
}
export const FURNITURE_FLOORS: readonly string[];
export const FURNITURE_TYPES: readonly WorkerFurnitureType[];
export function normalizeRot(value: number): number;
export function storedFurnitureItem(raw: unknown): WorkerFurnitureItem | null;
export function buildFurnitureItem(
  input: unknown,
  existing: WorkerFurnitureItem | null,
  rooms: readonly WorkerFurnitureRoom[],
  models: readonly { id: string; name: string; w: number; d: number; h: number }[],
): WorkerFurnitureItem;
export function furnitureRooms(roomsJson: unknown): WorkerFurnitureRoom[];
export function roomAt(rooms: readonly WorkerFurnitureRoom[], floor: string, x: number, y: number): WorkerFurnitureRoom | null;
export function mapFieldPath(field: string, key: string): string;
