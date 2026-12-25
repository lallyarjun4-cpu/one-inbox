// What a Discord message may look like. The same limits count for posts and for answers to a button.

export interface Message {
  content?: string;
  flags?: number;
  allowed_mentions?: { parse?: string[] };
  components?: { type: number; components: Component[] }[];
  embeds?: unknown[];
}

export interface Component {
  type: number; // 2 button, 3 list to pick from
  style?: number;
  label?: string;
  custom_id?: string;
  url?: string;
  disabled?: boolean;
  placeholder?: string;
  options?: { label: string; value: string; description?: string; default?: boolean }[];
}

/** What is wrong with it, or null when Discord would take it. `flags`: the ones that may be set here. */
export function checkMessage(message: Message, flags = 4): string | null {
  if (!message || typeof message !== 'object') return 'not a message';
  const { content = '', components = [], embeds = [] } = message;
  if ((message.flags ?? 0) & ~flags) return `flags ${message.flags} can't be set here`;
  if (!content && !components.length && !embeds.length) return 'empty message';
  if ([...content].length > 2000) return 'content is longer than 2000';
  if (components.length > 5) return 'more than 5 rows';
  const ids = new Set<string>();
  for (const row of components) {
    if (row.type !== 1) return 'components must be in rows';
    if (!row.components.length) return 'an empty row';
    const lists = row.components.filter((component) => component.type === 3).length;
    if (lists && row.components.length > 1) return 'a list needs a row of its own';
    if (row.components.length > 5) return 'more than 5 buttons in a row';
    for (const component of row.components) {
      const problem = component.type === 3 ? checkList(component) : checkButton(component);
      if (problem) return problem;
      if (component.custom_id && ids.has(component.custom_id)) return `custom_id twice: ${component.custom_id}`;
      if (component.custom_id) ids.add(component.custom_id);
    }
  }
  return null;
}

function checkButton(button: Component): string | null {
  if (button.type !== 2) return `unknown component ${button.type}`;
  if (!button.label || button.label.length > 80) return 'a button label must be 1 to 80 characters';
  if (button.style === 5) return button.url && /^https?:\/\//.test(button.url) && button.url.length <= 512 && !button.custom_id ? null : 'a link button needs a url and no custom_id';
  if (![1, 2, 3, 4].includes(button.style ?? 0)) return 'unknown button style';
  return button.custom_id && button.custom_id.length <= 100 && !button.url ? null : 'a button needs a custom_id of 1 to 100 characters';
}

function checkList(list: Component): string | null {
  if (!list.custom_id || list.custom_id.length > 100) return 'a list needs a custom_id of 1 to 100 characters';
  if (list.placeholder && list.placeholder.length > 150) return 'placeholder is longer than 150';
  const options = list.options ?? [];
  if (options.length < 1 || options.length > 25) return 'a list needs 1 to 25 options';
  if (new Set(options.map((option) => option.value)).size !== options.length) return 'two options with the same value';
  if (options.some((option) => !option.label || option.label.length > 100 || !option.value || option.value.length > 100)) return 'option labels and values must be 1 to 100 characters';
  if (options.some((option) => (option.description?.length ?? 0) > 100)) return 'option description is longer than 100';
  return null;
}
