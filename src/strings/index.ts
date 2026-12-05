import { en } from './en'

/** The shape every language's strings must match. */
export type Strings = typeof en

/** The strings in the app's language. English is the only language so far. */
export const strings: Strings = en
