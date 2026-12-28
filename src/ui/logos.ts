import { bankOf } from '../lib/banks.ts'
import type { WalletKind } from '../lib/types.ts'

/** What a wallet's mark is drawn from. */
export interface Marked { kind: WalletKind; name?: string; bank?: string }

const files = import.meta.glob<string>('../logos/*.svg', { eager: true, query: '?url', import: 'default' })
/** Only the addresses are in the app's code. A picture loads when it is first shown. */
export const logoFile = (id: string): string | undefined => files[`../logos/${id}.svg`]

export const logoOf = (w: Marked): string | undefined => logoFile(bankOf(w)?.id ?? w.kind)
