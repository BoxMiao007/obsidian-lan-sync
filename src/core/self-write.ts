/**
 * 自写路径守卫：记录「本插件自己写盘」的路径及其短时忽略窗口。
 *
 * Obsidian 的文件监听会把插件的落盘（下载/覆盖/删除/冲突副本）当成用户改动，
 * 于是同步刚写完就再次触发一次自动同步（表现为“同步执行两次”）。
 * 用它标记本次写盘涉及的路径，事件回调里据此忽略这些自产事件；
 * 真实用户在别处的编辑仍会正常触发同步。
 */
import { normalizeVaultPath } from "./ignore";

export class SelfWriteGuard {
  /** path → 忽略截止时间（epoch ms） */
  private readonly until = new Map<string, number>();

  constructor(private readonly graceMs = 4000) {}

  /** 标记即将写入的路径（可含新建的父目录），graceMs 内产生的变更事件应被忽略。 */
  mark(paths: Iterable<string>, now: number = Date.now()): void {
    // 顺手清理过期项，避免长时间运行后无限堆积
    for (const [key, expiry] of this.until) {
      if (expiry <= now) this.until.delete(key);
    }
    const expiry = now + this.graceMs;
    for (const raw of paths) {
      const path = normalizeVaultPath(String(raw ?? ""));
      if (!path) continue;
      this.until.set(path, expiry);
      // 新建目录会触发 create 事件：父目录一并忽略
      let slash = path.lastIndexOf("/");
      while (slash > 0) {
        const dir = path.slice(0, slash);
        this.until.set(dir, expiry);
        slash = dir.lastIndexOf("/");
      }
    }
  }

  /** 该路径的变更是否由本插件自身写入引起（仍在忽略窗口内）。 */
  isSelfWrite(path: string, now: number = Date.now()): boolean {
    const key = normalizeVaultPath(String(path ?? ""));
    if (!key) return false;
    const expiry = this.until.get(key);
    if (expiry === undefined) return false;
    if (expiry <= now) {
      this.until.delete(key);
      return false;
    }
    return true;
  }
}
