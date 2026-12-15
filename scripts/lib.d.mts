import type { SupabaseClient } from '@supabase/supabase-js'

export function pinToPassword(pin: string, pinSuffix: string): string
export function isValidPin(pin: string): boolean
export function loginEmail(slug: string, loginEmailBase: string): string
export function requiredEnv(name: string): string
export function serviceClient(): SupabaseClient
export function loginSlug(name: string): string
export const MEMBER_COLOR_PALETTE: string[]
export function isValidHexColor(color: string): boolean
export function paletteColor(sortOrder: number): string
export function contrastWithWhite(hex: string): number
