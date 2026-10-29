// App dock (spec 18). The list comes from launcher.config.json through
// server/launcherPlugin.ts, which never sends target or args to the client.

export interface LauncherAppDto {
  id: string;
  name: string;
  icon?: string; // Phosphor name, kebab-case
  image?: string; // file name in public/app-icons/
  autoIcon?: true; // neither: the target's own Windows icon, from appIconUrl(id)
  color?: string;
}

export type LauncherListDto =
  | { status: 'ok'; canLaunch: boolean; groups: LauncherAppDto[][] }
  | { status: 'missing' }
  | { status: 'invalid'; error: string };
