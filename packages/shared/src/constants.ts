export const STORAGE_KEY_PREFIX = "wikiguessr-";
export const THEME_STORAGE_KEY = `${STORAGE_KEY_PREFIX}theme`;

/** Words, newlines, whitespace runs and punctuation runs, in that order. */
export const TOKEN_REGEX = /([\p{L}0-9]+)|(\n)|(\s+)|([^\s\p{L}0-9]+)/gu;

export const MAX_GUESS_LENGTH = 100;

export const HINT_PENALTY = 20;
export const MIN_GUESSES_FOR_HINT = 20;

export const COOP_CODE_REGEX = /^[A-Z2-9]{6}$/;
export const COOP_MAX_PLAYERS = 4;
export const DISPLAY_NAME_MAX_LENGTH = 30;
