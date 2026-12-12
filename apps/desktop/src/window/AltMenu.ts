import type { ContextMenuItem } from "@t3tools/contracts";
import { Menu, MessageChannelMain, type BrowserWindow } from "electron";

import { ALT_MENU_CHANNEL } from "../ipc/channels.ts";

function menuItems(menu: Menu, commands: Map<string, Electron.MenuItem>): ContextMenuItem[] {
  const items: ContextMenuItem[] = [];
  let separatorBefore = false;
  for (const item of menu.items) {
    if (!item.visible) continue;
    if (item.type === "separator") {
      separatorBefore = true;
      continue;
    }
    const id = String(item.commandId);
    if (item.enabled && !item.submenu) commands.set(id, item);
    const shortcut = item.accelerator?.replace(/CommandOrControl|CmdOrCtrl/, "Ctrl");
    items.push({
      id,
      label: item.label.replaceAll("&&", "&"),
      disabled: !item.enabled,
      separatorBefore,
      ...(shortcut && { detail: shortcut }),
      ...(item.submenu && { children: menuItems(item.submenu, commands) }),
    });
    separatorBefore = false;
  }
  return items;
}

export function openAltMenu(window: BrowserWindow, y: number) {
  const menu = Menu.getApplicationMenu();
  if (!menu || window.isDestroyed()) return;
  const contents = window.webContents;
  const native = () => menu.popup({ window, x: 0, y });
  if (!contents.isFocused() || contents.isCrashed()) {
    native();
    return;
  }

  // Wait for the page before sending the menu. A stalled page must still let the
  // user restore the bundled frontend, without opening a second menu on recovery.
  const { port1, port2 } = new MessageChannelMain();
  // oxlint-disable-next-line effecttsgo/global-timers -- The native menu deadline runs in Electron input callbacks outside Effect fibers.
  const timeout = setTimeout(() => {
    port1.close();
    if (!window.isDestroyed() && window.isFocused()) native();
  }, 300);
  port1.once("message", () => {
    clearTimeout(timeout);
    if (window.isDestroyed() || !window.isFocused()) {
      port1.close();
      return;
    }
    const commands = new Map<string, Electron.MenuItem>();
    port1.once("message", ({ data }) => {
      port1.close();
      if (window.isDestroyed() || !window.isFocused() || typeof data !== "string") return;
      const item = commands.get(data);
      if (item?.enabled && item.visible && Menu.getApplicationMenu() === menu) {
        item.click({}, window, contents);
      }
    });
    port1.postMessage({ items: menuItems(menu, commands), y: y / contents.getZoomFactor() });
  });
  port1.start();
  contents.postMessage(ALT_MENU_CHANNEL, null, [port2]);
}
