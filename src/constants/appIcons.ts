import {
  AppWindow,
  Browser,
  ChartLine,
  Code,
  DiscordLogo,
  GameController,
  Gauge,
  Gear,
  Note,
  Notepad,
  SpotifyLogo,
  TerminalWindow,
  Trash,
  Users,
  WhatsappLogo,
  SquaresFourIcon,
  FolderIcon,
  type Icon,
} from '@phosphor-icons/react';

// Phosphor icons the app dock can show by name (`icon` in
// launcher.config.json, spec 18). Curated on purpose: importing all of
// Phosphor by name would add ~1 MB to the bundle. To add one, import it above
// and add a line with its kebab-case name (as on phosphoricons.com).
export const APP_ICONS: Record<string, Icon> = {
  browser: Browser,
  'chart-line': ChartLine,
  code: Code,
  'discord-logo': DiscordLogo,
  'game-controller': GameController,
  gauge: Gauge,
  gear: Gear,
  note: Note,
  notepad: Notepad,
  'spotify-logo': SpotifyLogo,
  'terminal-window': TerminalWindow,
  trash: Trash,
  users: Users,
  'whatsapp-logo': WhatsappLogo,
  'squares-four': SquaresFourIcon,
  'folder': FolderIcon
};

const warnedNames = new Set<string>();

/** The icon for `name`, or AppWindow (with a console.warn, once per name) when it is not in APP_ICONS. */
export function resolveAppIcon(name: string): Icon {
  const icon = Object.hasOwn(APP_ICONS, name) ? APP_ICONS[name] : undefined;
  if (icon) return icon;
  if (!warnedNames.has(name)) {
    warnedNames.add(name);
    console.warn(`[launcher] Unknown icon "${name}": add it to src/constants/appIcons.ts`);
  }
  return AppWindow;
}
