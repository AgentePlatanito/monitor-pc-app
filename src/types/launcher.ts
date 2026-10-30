// App dock (specs 18 and 19). The list comes from launcher.config.json through
// server/launcherPlugin.ts, which never sends target, args or process to the
// client. A group holds programs and one-level folders of programs.

export interface LauncherAppDto {
  kind: 'app';
  id: string;
  name: string;
  icon?: string; // Phosphor name, kebab-case
  image?: string; // file name in public/app-icons/
  autoIcon?: true; // neither: the target's own Windows icon, from appIconUrl(id)
  color?: string;
}

export interface LauncherFolderDto {
  kind: 'folder';
  id: string;
  name: string;
  icon?: string; // a folder always has icon or image
  image?: string;
  color?: string;
  apps: LauncherAppDto[];
}

export type LauncherItemDto = LauncherAppDto | LauncherFolderDto;

export type LauncherListDto =
  | { status: 'ok'; canLaunch: boolean; groups: LauncherItemDto[][] }
  | { status: 'missing' }
  | { status: 'invalid'; error: string };

/** Ids of the programs open on the PC (never folders). Localhost only. */
export interface RunningAppsDto {
  running: string[];
}
