// What a test that works in a copy of the repository copies: the plugin's own folders at the repository's root. What else lies there
// (plan\, a note of the user) stays out: such a file can go away while the tests run, and the copy then fails.
import { relative, sep } from 'node:path';

export const PLUGIN_FOLDERS = ['.claude-plugin', 'agents', 'hooks', 'skills'];

/** Whether the path `src` is the root `repo` itself or lies in a folder of the plugin (for the `filter` of a copy). */
export const inPlugin = (repo, src) => src === repo || PLUGIN_FOLDERS.includes(relative(repo, src).split(sep)[0]);
