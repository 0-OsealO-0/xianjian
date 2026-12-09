#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成先见「课程资料库」索引（多校来源）。

只读各仓库的文件清单（git ls-tree），不下载文件内容；输出 JSON 由
原型/library-*.js 载入。上游更新后重跑即可：

    python 大报告/工具/build_library.py            # 全部来源
    python 大报告/工具/build_library.py pku seu    # 指定来源

依赖：git（首次运行会做 blobless 浅克隆，缓存在 大报告/工具/.cache）。
"""
import json
import os
import re
import subprocess
import sys
import time
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
PROTO = os.path.normpath(os.path.join(HERE, "..", "原型"))
CACHE = os.path.join(HERE, ".cache")

# ---------------------------------------------------------------- 来源配置
# branches: (ref, 类别, 课程深度, 忽略的一级目录)
SOURCES = [
    dict(id="pku", name="北京大学", short="北大", dir="libpku",
         repo="lib-pku/libpku",
         branches=[("master", None, 2, ())],
         note="lib-pku 民间整理：期末/期中、答案、课件、笔记、作业"),
    dict(id="seu", name="东南大学", short="东南", dir="seu",
         repo="zjdx1998/seucourseshare",
         branches=[
             ("04-信息科学与工程学院", "信息学院", 2, ()),
             ("57-网络空间安全学院", "网安学院", 1, ("参考书籍",)),
             ("71-软件学院", "软件学院", 1, ("branch", "readme.assets")),
             ("大类通识基础(数学)", "数学基础", 1, ()),
             ("大类通识基础(物理)", "物理基础", 1, ("资料",)),
             ("选修", "选修", 1, ()),
             ("校级竞赛类", "竞赛", 1, ()),
         ],
         note="东南大学课程共享计划：各学院分支里的试卷、课件、实验"),
    dict(id="thu", name="清华大学", short="清华", dir="rekcarc",
         repo="PKUanonym/REKCARC-TSC-UHT",
         branches=[("master", None, 2, ("source",))],
         note="清华计算机系课程攻略：按学期与课程整理的试卷、答案、资料"),
    dict(id="zju", name="浙江大学", short="浙大", dir="zju-icicles",
         repo="QSCTech/zju-icicles",
         branches=[("master", "浙大课程", 1, (".github",))],
         note="浙大课程攻略共享计划：160+ 门课的课件、试卷、笔记"),
]

CODE_EXT = {
    "c", "h", "cpp", "cc", "hpp", "java", "py", "m", "mm", "asm", "lc", "s",
    "js", "ts", "html", "htm", "css", "json", "xml", "yml", "yaml", "sh",
    "bat", "ps1", "sln", "vcxproj", "filters", "user", "result", "o", "obj",
    "class", "jar", "pyc", "ipynb", "md5", "gitignore", "gitattributes",
    "tex", "bib", "sty", "cls", "v", "sv", "vhd", "qpf", "sof", "mif",
}
DOC_EXT = {
    "pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "txt", "md", "rtf",
    "zip", "rar", "7z", "tar", "gz", "jpg", "jpeg", "png", "gif", "bmp",
    "webp", "djvu", "epub", "wps", "et", "dps",
}
SKIP_FILES = {".gitignore", ".gitattributes", "readme.md", "license",
              "contributing.md", "privacy.md", "readme", ".ds_store"}

YEAR_RE = re.compile(r"(?<!\d)((?:19|20)\d{2})(?!\d)")
TERM_RE = re.compile(r"(?:19|20)\d{2}\s*[-–—]\s*(?:19|20)?\d{2}")


def sh(args, cwd):
    r = subprocess.run(["git", "-c", "core.quotepath=false"] + args, cwd=cwd,
                       capture_output=True, text=True, encoding="utf-8",
                       errors="replace", timeout=900)
    if r.returncode:
        raise SystemExit("git %s 失败：%s" % (" ".join(args[:3]), r.stderr[-300:]))
    return r.stdout


def ensure(src):
    d = os.path.join(CACHE, src["dir"])
    if not os.path.isdir(os.path.join(d, ".git")):
        os.makedirs(CACHE, exist_ok=True)
        print("· 克隆 %s ..." % src["repo"], flush=True)
        sh(["clone", "--filter=blob:none", "--no-checkout", "--quiet",
            "https://github.com/" + src["repo"], d], HERE)
    if src["id"] == "seu":
        sh(["fetch", "--filter=blob:none", "--quiet", "origin",
            "+refs/heads/*:refs/remotes/origin/*"], d)
    return d


def ls(ref, d):
    return [p for p in sh(["ls-tree", "-r", "--name-only", ref], d).splitlines() if p]


def tags_of(name, ext):
    n = name.lower()
    t = []
    if re.search(r"试卷|试题|期末|期中|真题|考试|exam|quiz|test", n):
        t.append("试卷")
    if re.search(r"答案|解答|参考解|answer|solution|sol\b", n):
        t.append("答案")
    if re.search(r"笔记|整理|知识点|复习|提纲|总结|note|cheat", n):
        t.append("笔记")
    if ext in ("ppt", "pptx"):
        t.append("课件")
    if ext in ("zip", "rar", "7z", "tar", "gz"):
        t.append("资料")
    if re.search(r"作业|hw\d|homework|assignment|lab\d|实验报告", n):
        t.append("作业")
    if re.search(r"教材|课本|book|讲义", n):
        t.append("教材")
    if ext in ("doc", "docx", "wps", "rtf", "et", "dps"):
        t.append("文档")
    if ext in ("txt", "md"):
        t.append("文本")
    if ext in ("jpg", "jpeg", "png", "gif", "bmp", "webp") and not t:
        t.append("扫描")
    if not t:
        t.append("其他")
    return t


def year_of(name):
    m = TERM_RE.search(name)
    if m:
        m2 = YEAR_RE.search(m.group(0))
        if m2:
            return int(m2.group(1))
    ys = [int(y) for y in YEAR_RE.findall(name) if 1990 <= int(y) <= 2035]
    return ys[0] if ys else None


def collect(src):
    d = ensure(src)
    courses = {}
    for ref, cat, depth, skip in src["branches"]:
        refname = ("origin/" + ref) if src["id"] == "seu" else "master"
        plist = ls(refname, d)
        for p in plist:
            parts = p.split("/")
            fname = parts[-1]
            if fname.lower() in SKIP_FILES or fname.startswith("."):
                continue
            if parts[0] in skip or parts[0].startswith(".github"):
                continue
            ext = fname.rsplit(".", 1)[-1].lower() if "." in fname else ""
            if ext not in DOC_EXT or ext in CODE_EXT:
                continue
            if src["id"] == "pku" and parts[0] == "通选课":
                kd = 2
                if len(parts) > 2 and re.fullmatch(r"[A-F]", parts[1]):
                    kd = 3
            else:
                kd = depth
            if len(parts) <= kd:          # 直接躺在类别目录下的零散文件
                continue
            cparts = parts[:kd]
            cname = cparts[-1].strip()
            if not cname or cname.lower() in ("readme", "source"):
                continue
            scat = cat if cat else cparts[0]
            if src["id"] == "pku" and cparts[0] == "通选课":
                scat = "通选课"
            key = (scat, cname)
            c = courses.get(key)
            if not c:
                c = courses[key] = dict(cat=scat, name=cname,
                                        dir="/".join(cparts), br=ref,
                                        files=[])
            c["files"].append(dict(p=p, n=fname, t=tags_of(fname, ext),
                                   y=year_of(fname)))
    return courses


def build(src):
    courses = collect(src)
    out = []
    for (cat, name), c in sorted(courses.items(), key=lambda kv: (kv[0][0], -len(kv[1]["files"]))):
        fs = c["files"]
        tc = Counter()
        for f in fs:
            for t in f["t"]:
                tc[t] += 1
        tc = {k: v for k, v in sorted(tc.items(), key=lambda kv: -kv[1])}
        ys = sorted({f["y"] for f in fs if f["y"]})
        out.append(dict(
            id="%s|%s|%s" % (src["id"], cat, name), src=src["id"],
            cat=cat, name=name, dir=c["dir"], br=c["br"],
            n=len(fs), typeCounts=tc,
            years=[str(y) for y in ys],
            xj=[], ai=("人工智能" in name), sub=None,
            files=[dict(p=x["p"], n=x["n"], t=x["t"], y=x["y"]) for x in fs],
        ))
    out.sort(key=lambda c: (-c["n"], c["name"]))
    return out


def main(argv):
    want = set(argv) or {s["id"] for s in SOURCES}
    metas, per = [], {}
    for src in SOURCES:
        if src["id"] not in want:
            continue
        print("· %s %s" % (src["short"], src["repo"]), flush=True)
        cs = build(src)
        per[src["id"]] = cs
        d = os.path.join(CACHE, src["dir"])
        try:
            head = sh(["rev-parse", "--short", "HEAD"], d).strip()
        except SystemExit:
            head = ""
        metas.append(dict(id=src["id"], name=src["name"], short=src["short"],
                          repo=src["repo"], note=src["note"],
                          c=len(cs), n=sum(c["n"] for c in cs), commit=head,
                          date=time.strftime("%Y-%m-%d")))
        print("   %d 门课 / %d 份文件" % (len(cs), sum(c["n"] for c in cs)), flush=True)

    # 先见课程 -> 资料库课程 的对应（任务页「去哪学」用）
    mapping = build_map(per)
    pku_map = read_pku_map()
    for xj, refs in pku_map.items():
        for r in refs:
            mapping.setdefault(xj, []).extend(
                [dict(src="pku", id="pku|" + r["id"], name=r.get("name", ""))])
    inv = {}
    for xj, refs in mapping.items():
        for r in refs:
            inv.setdefault(r["id"], []).append(xj)
    for cs in per.values():
        for c in cs:
            c["xj"] = inv.get(c["id"], [])
    meta_pku = next((m for m in metas if m["id"] == "pku"), None)
    meta = None
    if meta_pku:
        meta = dict(generated=metas[0].get("date", ""), commit=meta_pku["commit"],
                    courses=sum(m["c"] for m in metas),
                    files=sum(m["n"] for m in metas),
                    sources=metas)
    write(os.path.join(PROTO, "library-sources.js"),
          "/* 由 大报告/工具/build_library.py 生成：课程资料库来源 */\n"
          "window.XJ_LIB_SOURCES=%s;\n" % js(metas))
    for sid, cs in per.items():
        fname = "library-data.js" if sid == "pku" else "library-data-%s.js" % sid
        if sid == "pku":
            body = "window.XJ_LIB_DATA=%s;\n" % js(dict(meta=meta or metas[0], courses=cs))
        else:
            body = ("window.XJ_LIB_EXTRA=window.XJ_LIB_EXTRA||{};"
                    "window.XJ_LIB_EXTRA[%s]=%s;\n" % (json.dumps(sid), js(dict(courses=cs))))
        write(os.path.join(PROTO, fname), "/* 由 build_library.py 生成，勿手改 */\n" + body)
    extra_map = {}
    for xj, refs in mapping.items():
        rs = [r for r in refs if r.get("src") != "pku"]
        if rs:
            extra_map[xj] = rs
    write(os.path.join(PROTO, "library-map-extra.js"),
          "/* 由 build_library.py 生成：先见课程 -> 其他学校资料库课程 */\n"
          "window.XJ_LIB_MAP_EXTRA=%s;\n" % js(extra_map))
    md = write_md(metas, per)
    print("· 写入 %s" % md)
    print("· 映射 %d 个先见课程 id" % len(mapping))


def write_md(metas, per):
    """生成 大报告/课程资料库.md：给不打开网页也能翻的人一份总表。"""
    lines = ["# 课程资料库索引（生成物）", "",
             "> 由 `大报告/工具/build_library.py` 生成，勿手改；索引更新于 %s。" % time.strftime("%Y-%m-%d"),
             "> 共 %d 个来源、%d 门课、%d 份文件。网页版见 `大报告/原型/library.html`（可搜索、按类型筛、按学校切）。" %
             (len(metas), sum(m["c"] for m in metas), sum(m["n"] for m in metas)),
             "> 文件仍在各校 GitHub 仓库，本仓库只存索引；下载请走网页里的加速链接。", ""]
    for m in metas:
        cs = per.get(m["id"], [])
        lines.append("## %s（%s）— %d 门 / %d 份" % (m["name"], m["repo"], m["c"], m["n"]))
        lines.append("")
        lines.append("| 课程 | 类别 | 份数 | 类型 | 年份 |")
        lines.append("| --- | --- | ---: | --- | --- |")
        for c in cs:
            tc = sorted(((t, n) for t, n in c["typeCounts"].items()), key=lambda x: -x[1])
            types = "、".join("%s %d" % (t, n) for t, n in tc[:4]) or "—"
            years = list(c["years"])
            if years:
                ys = "%s–%s" % (min(years), max(years)) if len(years) > 1 else "%s" % years[0]
            else:
                ys = "—"
            lines.append("| %s | %s | %d | %s | %s |" % (c["name"], c["cat"] or "—", c["n"], types, ys))
        lines.append("")
    path = os.path.normpath(os.path.join(HERE, "..", "课程资料库.md"))
    write(path, "\n".join(lines).rstrip() + "\n")
    return path


def build_map(per):
    """跨校对应：先见课程 id -> [{src,id,name}]。只放名称能对上的课。"""
    seu = {(c["cat"], c["name"]): c for c in per.get("seu", [])}
    thu = {(c["cat"], c["name"]): c for c in per.get("thu", [])}
    zju = {c["name"]: c for c in per.get("zju", [])}

    def sel(src, table, *keys):
        out = []
        for cat, name in keys:
            c = table.get((cat, name))
            if c:
                out.append(dict(src=src, id=c["id"], name=c["name"]))
        return out

    m = {}
    def put(xj, refs):
        refs = [r for r in refs if r]
        if refs:
            m[xj] = refs

    put("gaoshu", sel("seu", seu, ("数学基础", "高等数学(A)")) +
                   sel("thu", thu, ("大一上", "高等数学")) + sel("thu", thu, ("大一下", "高等数学")))
    put("xiandai", sel("seu", seu, ("数学基础", "几何与代数(B)")) +
                   sel("thu", thu, ("大一上", "线性代数")))
    put("gailv", sel("seu", seu, ("软件学院", "概率论")) +
                 sel("thu", thu, ("大二下", "概率论与数理统计")))
    put("fubian", sel("thu", thu, ("大二上", "复变函数引论")))
    put("dawu", sel("seu", seu, ("软件学院", "大物")) +
                sel("thu", thu, ("大一上", "大学物理")))
    put("shudian", sel("seu", seu, ("网安学院", "数字电路")))
    put("dianlu", sel("seu", seu, ("信息学院", "电子线路基础")))
    put("modian", sel("seu", seu, ("信息学院", "模电实验")))
    put("dccd", sel("seu", seu, ("信息学院", "电磁场与电磁波")))
    put("txyl", sel("seu", seu, ("信息学院", "通信原理（双语）")))
    put("weiji", sel("seu", seu, ("信息学院", "计算机组织与体系结构性能设计")))
    put("csco", sel("seu", seu, ("信息学院", "计算机组织与体系结构性能设计"),
                    ("网安学院", "计算机组织与结构")))
    put("csds", sel("seu", seu, ("网安学院", "数据结构"),
                    ("软件学院", "数据结构与算法")))
    put("csos", sel("seu", seu, ("软件学院", "OS实验")))
    put("csnet", sel("seu", seu, ("软件学院", "计算机网络")))
    put("cpp", sel("seu", seu, ("信息学院", "C++上"), ("信息学院", "C++下")))
    return m


def read_pku_map():
    """读已有的 library-map.js（北大部分），用于把「先见」标记写进 pku 课程。"""
    p = os.path.join(PROTO, "library-map.js")
    if not os.path.exists(p):
        return {}
    txt = open(p, encoding="utf-8").read()
    m = re.search(r"window\.XJ_LIB_MAP\s*=\s*(\{.*\});?", txt, re.S)
    if not m:
        return {}
    try:
        return json.loads(m.group(1))
    except ValueError:
        return {}


def js(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def write(path, text):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)
    print("   写入 %s（%.0f KB）" % (os.path.basename(path), len(text.encode("utf-8")) / 1024))


if __name__ == "__main__":
    main(sys.argv[1:])
