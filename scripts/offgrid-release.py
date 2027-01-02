#!/usr/bin/env python3
"""Prepare, verify and explicitly publish OFFGRID releases from a reviewed plan.

Production signing stays in the existing vault-backed builders. Nothing is
published by prepare or verify. Failed publication leaves drafts for review.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import signal
import shutil
import subprocess
import sys
import time
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
REPO = "grizgza/operation-offgrid"
APK_CERT = "a3838bbf7ca32586214a55ef91d6af29a894c8c6d7b4df31997a2703f9dd7e90"
SERVER_PIN = "43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af"


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def run(*args, **kwargs):
    return subprocess.run([str(a) for a in args], check=True, **kwargs)


def run_packaging(*args, volume):
    """Monitor only the process group created for this packaging stage."""
    require(shutil.disk_usage(volume).free >= 5 * 1024**3, "Operational storage reserve unavailable")
    process = subprocess.Popen([str(a) for a in args], start_new_session=True)
    while process.poll() is None:
        if shutil.disk_usage(volume).free < 5 * 1024**3:
            os.killpg(process.pid, signal.SIGTERM)
            process.wait()
            raise SystemExit("Packaging stopped at the 5 GiB storage reserve; inspect partial outputs")
        time.sleep(1)
    require(process.returncode == 0, "Packaging stage failed")


def starting_storage(volume, release_version):
    require(shutil.disk_usage(volume).free >= 10 * 1024**3,
            "Starting storage threshold not met")


def build_payload(revision_id, release_version, directory):
    revision(revision_id)
    version(release_version)
    require(not directory.exists(), "Build output directory must not exist")
    starting_storage(directory.parent, release_version)
    run_packaging(sys.executable, ROOT / "scripts/build-offgrid-final-android.py",
                  "--build", "--unified", "--revision", revision_id, "--release-version", release_version,
                  "--output-directory", directory, volume=directory.parent)


def output(*args):
    return subprocess.check_output([str(a) for a in args], text=True).strip()


def version(s):
    require(isinstance(s, str) and re.fullmatch(r"(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})", s),
            "Canonical numeric version required")
    return tuple(map(int, s.split(".")))


def revision(s):
    require(isinstance(s, str) and re.fullmatch(r"[a-f0-9]{40}", s), "Full Git revision required")
    return s


def load(path):
    return json.loads(path.read_text())


def file_at(base, value):
    return (base / value).resolve(strict=True)


def names(plan):
    v, c = plan["version"], plan["companionVersion"]
    version(v)
    version(c)
    sources = plan["sources"]
    require(isinstance(sources, dict), "Sources must map full revisions to versions")
    if plan.get("publicBaseline"):
        require(not sources and not plan.get("sourceSpecificName") and not plan.get("legacyDiscoveryName"),
                "A public baseline must not include a managed update")
        revision(plan["revision"])
        return [f"offgrid-companion-v{c}.apk", f"offgrid-v{v}-android-arm64.tar.gz", None, "SHA256SUMS"]
    require(sources, "Managed releases require qualified sources")
    for rev, ver in sources.items():
        revision(rev)
        require(version(ver) < version(v), "Update must be newer than every source")
    require(revision(plan["revision"]) not in sources, "Target cannot also be a source")
    require(not plan.get("sourceSpecificName") or len(sources) == 1, "Source-specific naming needs one source")
    require(not plan.get("legacyDiscoveryName") or len(sources) == 1, "Legacy naming needs one source")
    require(not (plan.get("legacyDiscoveryName") and plan.get("sourceSpecificName")), "Conflicting naming modes")
    if plan.get("legacyDiscoveryName"):
        managed = f"offgrid-managed-{next(iter(sources))[:12]}-to-{plan['revision'][:12]}-v{v}.tar.gz"
    elif plan.get("sourceSpecificName"):
        old = next(iter(sources.values()))
        managed = f"offgrid-server-v{old}-to-v{v}-managed.tar.gz"
    else:
        managed = f"offgrid-server-v{v}-managed.tar.gz"
    return [f"offgrid-companion-v{c}.apk", f"offgrid-v{v}-android-arm64.tar.gz", managed, "SHA256SUMS"]


def public_names(plan):
    return [name for name in names(plan) if name is not None]


def release_notes(plan, folder):
    apk, fresh, _, sums = names(plan)
    base = f"https://github.com/{REPO}/releases/download/v{plan['version']}/"
    def size(name):
        return f"{(folder / name).stat().st_size / 1024**2:.1f} MiB"
    raw = f"https://raw.githubusercontent.com/{REPO}/{revision(plan['revision'])}/"
    managed = names(plan)[2]
    update = ""
    if managed:
        sources = ", ".join(sorted(plan["sources"].values()))
        guidance = plan.get("updateGuidance") or (
            f"Check for updates in the Companion. This release supports qualified installations of {sources}.")
        update = ("## Already using OFFGRID?\n\n" + guidance +
                  "\n\nNever use the fresh installer to update an existing installation.\n\n---")
    issues = plan.get("knownIssues", [])
    known = "## Known limitations\n\n" + "\n".join("- " + item for item in issues) + "\n\n---" if issues else ""
    highlights = plan.get("highlights", ["OFFGRID installation and update improvements."])
    values = dict(serverVersion=plan["version"], companionVersion=plan["companionVersion"],
                  companionDownloadUrl=base + apk, freshDownloadUrl=base + fresh, checksumsUrl=base + sums,
                  companionSize=size(apk), installerSize=size(fresh),
                  brandDarkUrl=raw + "admin/public/branding/operation-offgrid-dark-transparent.png",
                  brandLightUrl=raw + "admin/public/branding/operation-offgrid-light-transparent.png",
                  screenshotDarkUrl=raw + "docs/assets/screenshots/command-center-dark.webp",
                  screenshotLightUrl=raw + "docs/assets/screenshots/command-center-light.webp",
                  guideUrl=plan.get("guideUrl", f"https://github.com/{REPO}/blob/{plan['revision']}/GETTING_STARTED.md"),
                  intro=plan.get("intro", "Turn a compatible Android device into a portable offline digital basecamp."),
                  highlights="\n".join("- " + h for h in highlights), updateSection=update, knownIssues=known)
    template = (ROOT / "docs/templates/RELEASE_NOTES.md").read_text()
    return template.format(**values)


def verify_apk(apk, plan):
    require(digest(apk) == plan["companionSha256"], "Companion SHA-256 mismatch")
    signer = os.environ.get("OFFGRID_APKSIGNER", "apksigner")
    aapt = os.environ.get("OFFGRID_AAPT", "aapt")
    certs = output(signer, "verify", "--print-certs", apk)
    require(re.findall(r"Signer #\d+ certificate SHA-256 digest: ([a-f0-9]+)", certs) == [APK_CERT],
            "Unexpected APK signing identity")
    badging = output(aapt, "dump", "badging", apk)
    require(f"versionCode='{plan['companionVersionCode']}'" in badging and
            f"versionName='{plan['companionVersion']}'" in badging and
            "name='com.glowview.offgrid'" in badging, "Unexpected Companion package or version")


def verify_set(folder, plan):
    sys.path.insert(0, str(ROOT / "install"))
    import offgrid_unified as unified
    import offgrid_unified_update as driver
    require(unified.FINGERPRINT == SERVER_PIN, "Server trust pin changed")
    apk, fresh, managed, sums = names(plan)
    require({p.name for p in folder.iterdir()} == set(public_names(plan)) | {"release-plan.json", "release-notes.md"},
            "Unexpected files in release directory")
    for name in public_names(plan):
        p = folder / name
        require(p.is_file() and not p.is_symlink(), "Unsafe release asset")
    expected = "".join(f"{digest(folder / n)}  {n}\n" for n in sorted(n for n in (apk, fresh, managed) if n))
    require((folder / sums).read_text() == expected, "Checksum inventory mismatch")
    verify_apk(folder / apk, plan)
    with unified.authenticated_distribution(folder / fresh, expected_sha=digest(folder / fresh)) as (work, manifest):
        require(manifest["version"] == plan["version"] and manifest["revision"] == plan["revision"],
                "Fresh installer identity mismatch")
        require(manifest.get("installerProtocol") == 1 and manifest.get("releaseChannel") == "stable"
                and manifest.get("nodeMajor") == 24 and manifest.get("nodeAbi") == 137
                and version(manifest["minimumCompanionVersion"]) <= version(plan["companionVersion"]),
                "Companion cannot install the signed server")
        if managed is None:
            return
        mf, scratch, _ = driver.package.read_outer_package(folder / managed, work / "public-key.pem")
        try:
            require(mf["version"] == plan["version"] and mf["revision"] == plan["revision"]
                    and mf.get("signer", {}).get("keyId") == unified.KEY_ID
                    and mf.get("releaseProvenance", {}).get("kind") == "unified-production-update"
                    and mf["releaseProvenance"].get("baseArchiveSha256") == manifest.get("sourceArchiveSha256"),
                    "Managed identity mismatch")
            require(all(driver.supports_source(mf, rev) for rev in plan["sources"])
                    and len(mf["supportedFrom"]) == len(plan["sources"]), "Managed source list mismatch")
        finally:
            shutil.rmtree(scratch)


def write_release_metadata(folder, plan, base):
    public_plan = {k: plan[k] for k in ("version", "revision", "sources", "companionVersion",
                   "companionVersionCode", "companionSha256")}
    public_plan.update(sourceSpecificName=bool(plan.get("sourceSpecificName")),
                       legacyDiscoveryName=bool(plan.get("legacyDiscoveryName")),
                       publicBaseline=bool(plan.get("publicBaseline")))
    (folder / "release-plan.json").write_text(json.dumps(public_plan, indent=2) + "\n")
    if plan.get("notes"):
        shutil.copyfile(file_at(base, plan["notes"]), folder / "release-notes.md")
    else:
        (folder / "release-notes.md").write_text(release_notes(plan, folder))
    verify_set(folder, public_plan)


def assemble(plan_file, folder):
    """Assemble already signed artifacts without rebuilding or resigning them."""
    plan = load(plan_file)
    assets = names(plan)
    base = plan_file.parent
    require(not folder.exists(), "Output directory must not already exist")
    inputs = [(assets[0], file_at(base, plan["companionApk"]), plan["companionSha256"]),
              (assets[1], file_at(base, plan["signedFresh"]), plan["freshSha256"])]
    if assets[2]:
        inputs.append((assets[2], file_at(base, plan["signedManaged"]), plan["managedSha256"]))
    for _, path, checksum in inputs:
        require(digest(path) == checksum, "Signed input checksum mismatch: " + path.name)
    verify_apk(inputs[0][1], plan)
    require(shutil.disk_usage(folder.parent).free - sum(p.stat().st_size for _, p, _ in inputs) * 2
            >= 5 * 1024**3, "Insufficient assembly reserve")
    folder.mkdir()
    for name, path, _ in inputs:
        shutil.copyfile(path, folder / name)
    (folder / assets[3]).write_text("".join(f"{digest(folder / n)}  {n}\n"
                                          for n in sorted(n for n, _, _ in inputs)))
    write_release_metadata(folder, plan, base)


def prepare(plan_file, folder):
    plan = load(plan_file)
    assets = names(plan)
    require(version(plan["minimumCompanion"]) <= version(plan["companionVersion"]),
            "Minimum Companion exceeds the supplied APK")
    base = plan_file.parent
    require(not folder.exists(), "Output directory must not already exist")
    archive = file_at(base, plan["archive"])
    require(digest(archive) == plan["archiveSha256"], "Input archive checksum mismatch")
    apk = file_at(base, plan["companionApk"])
    verify_apk(apk, plan)
    # Existing builders use additional scratch space. Do not begin below the
    # repository threshold or when a conservative peak threatens the reserve.
    free = shutil.disk_usage(folder.parent).free
    starting_storage(folder.parent, plan["version"])
    require(free - (archive.stat().st_size * 5 + 1024**3) >= 5 * 1024**3, "Insufficient build headroom")
    qualification = file_at(base, plan["qualification"])
    target_report = load(qualification)
    require(target_report.get("result") == "PASS" and target_report.get("revision") == plan["revision"]
            and target_report.get("androidPayloadSha256") == plan["archiveSha256"],
            "Target qualification does not match the archive")
    reports = [file_at(base, x) for x in plan["sourceQualifications"]]
    qualified = {}
    for report in reports:
        r = load(report)
        require(r.get("result") == "PASS" and r.get("revision") == plan["revision"]
                and r.get("androidPayloadSha256") == plan["archiveSha256"]
                and r.get("databasePreserved") is True, "Source qualification does not match target")
        rev = revision(r["sourceRevision"])
        require(rev not in qualified, "Duplicate source qualification")
        qualified[rev] = r["sourceVersion"]
        if len(plan["sources"]) > 1:
            require(r.get("recoveryVerified") is True and r.get("supportedFrom") == sorted(plan["sources"]),
                    "Universal update requires recovery qualification for the same source set")
    require(qualified == plan["sources"], "Source versions differ from qualified installations")
    if len(qualified) > 1:
        for rev in qualified:
            driver = output("git", "-C", ROOT, "show", rev + ":install/offgrid_unified_update.py")
            require("MULTI_SOURCE_RECOVERY_VERSION = 1" in driver,
                    "Source needs a source-specific recovery bridge: " + rev)
    folder.mkdir()
    shutil.copyfile(apk, folder / assets[0])
    common = ["--archive", archive, "--sha256", plan["archiveSha256"], "--revision", plan["revision"],
              "--version", plan["version"]]
    run_packaging(sys.executable, ROOT / "scripts/build-offgrid-fresh-candidate.py", *common, "--unified",
        "--minimum-companion", plan["minimumCompanion"], "--output", folder / assets[1], "--sign", volume=folder)
    if assets[2] is not None:
        args = []
        for rev in plan["sources"]:
            args += ["--from-revision", rev]
        if plan.get("migrationPlans"):
            args += ["--migration-plans", file_at(base, plan["migrationPlans"])]
        for report in reports:
            args += ["--source-qualification", report]
        run_packaging(sys.executable, ROOT / "scripts/build-offgrid-unified-update.py", *common, *args,
            "--qualification", qualification, "--output", folder / assets[2], "--sign", volume=folder)
    (folder / assets[3]).write_text("".join(f"{digest(folder / n)}  {n}\n"
                                            for n in sorted(n for n in assets[:3] if n)))
    write_release_metadata(folder, plan, base)


def api(endpoint):
    return json.loads(output("gh", "api", endpoint))


def unused_tag(tag):
    result = subprocess.run(["gh", "api", f"repos/{REPO}/git/ref/tags/{tag}"],
                            capture_output=True, text=True)
    require(result.returncode != 0 and "HTTP 404" in result.stderr,
            f"Tag {tag} exists or could not be checked")


def public_request(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "offgrid-release-verification"}),
                                  timeout=120)


def verify_public(folder, plan, tags):
    """Verify unauthenticated discovery and stream the published assets."""
    endpoint = f"https://api.github.com/repos/{REPO}/releases"
    with public_request(endpoint + "?per_page=100") as response:
        releases = json.load(response)
    with public_request(endpoint + "/latest") as response:
        require(json.load(response)["tag_name"] == tags[0], "Public Latest mismatch")
    apk, fresh, managed, sums = names(plan)
    for tag, expected in ((tags[0], public_names(plan)), (tags[1], (apk,))):
        matches = [r for r in releases if r["tag_name"] == tag and not r["draft"] and not r["prerelease"]]
        require(len(matches) == 1, "Stable release not discoverable: " + tag)
        assets = {a["name"]: a for a in matches[0]["assets"]}
        for name in expected:
            url = f"https://github.com/{REPO}/releases/download/{tag}/{name}"
            require(name in assets and assets[name]["browser_download_url"] == url, "Public asset URL mismatch")
            h, size = hashlib.sha256(), 0
            with public_request(url) as response:
                for block in iter(lambda: response.read(1024 * 1024), b""):
                    h.update(block)
                    size += len(block)
            require(size == (folder / name).stat().st_size and h.hexdigest() == digest(folder / name),
                    "Public download differs: " + name)


def publish(folder):
    plan = load(folder / "release-plan.json")
    verify_set(folder, plan)
    require(plan.get("legacyDiscoveryName") or version(plan["companionVersion"]) >= (1, 0, 17),
            "Readable managed names require Companion 1.0.17 or newer; use legacy naming for a single source")
    tag, ctag = "v" + plan["version"], "companion-v" + plan["companionVersion"]
    unused_tag(tag)
    # Reuse the existing Companion release when its exact APK is unchanged.
    companion = None
    try:
        companion = api(f"repos/{REPO}/releases/tags/{ctag}")
    except subprocess.CalledProcessError:
        unused_tag(ctag)
    apk, fresh, managed, sums = names(plan)
    if companion:
        matches = [a for a in companion["assets"] if a["name"] == apk]
        require(len(matches) == 1 and matches[0].get("digest") == "sha256:" + plan["companionSha256"],
                "Existing Companion release differs")
    run("gh", "release", "create", tag, "-R", REPO, "--draft", "--target", plan["revision"],
        "--title", "Operation OFFGRID " + tag, "--notes-file", folder / "release-notes.md",
        *(folder / n for n in public_names(plan)))
    if companion is None:
        run("gh", "release", "create", ctag, "-R", REPO, "--draft", "--target", plan["revision"],
            "--title", "OFFGRID Companion " + plan["companionVersion"], "--notes",
            "Guided OFFGRID setup and server controls.", folder / apk)
    releases = api(f"repos/{REPO}/releases?per_page=100")
    def check_draft(t, expected):
        r = next(r for r in releases if r["tag_name"] == t and r["draft"])
        assets = {a["name"]: a for a in r["assets"]}
        require(set(assets) == set(expected), "Draft asset set mismatch")
        for n in expected:
            require(assets[n].get("digest") == "sha256:" + digest(folder / n)
                    and assets[n]["state"] == "uploaded", "Draft digest mismatch: " + n)
        return r["id"]
    sid = check_draft(tag, public_names(plan))
    cid = check_draft(ctag, (apk,)) if companion is None else None
    run("gh", "api", "-X", "PATCH", f"repos/{REPO}/releases/{sid}", "-F", "draft=false", "-f", "make_latest=true")
    if cid is not None:
        run("gh", "api", "-X", "PATCH", f"repos/{REPO}/releases/{cid}", "-F", "draft=false", "-f", "make_latest=false")
    require(api(f"repos/{REPO}/releases/latest")["tag_name"] == tag, "Latest designation mismatch")
    for t, expected in ((tag, public_names(plan)), (ctag, (apk,))):
        r = api(f"repos/{REPO}/releases/tags/{t}")
        assets = {a["name"]: a for a in r["assets"]}
        require(not r["draft"] and not r["prerelease"], "Release is not stable")
        for n in expected:
            require(assets[n].get("digest") == "sha256:" + digest(folder / n),
                    "Published asset digest mismatch: " + n)
    verify_public(folder, plan, (tag, ctag))
    print(f"https://github.com/{REPO}/releases/tag/{tag}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    b = sub.add_parser("build-payload", help="Build an unsigned production payload for qualification")
    b.add_argument("revision")
    b.add_argument("version")
    b.add_argument("directory", type=Path)
    p = sub.add_parser("prepare")
    p.add_argument("plan", type=Path)
    p.add_argument("directory", type=Path)
    p.add_argument("--sign", action="store_true", required=True)
    a = sub.add_parser("assemble", help="Verify and assemble already signed artifacts")
    a.add_argument("plan", type=Path)
    a.add_argument("directory", type=Path)
    for action in ("verify", "publish"):
        p = sub.add_parser(action)
        p.add_argument("directory", type=Path)
        if action == "publish":
            p.add_argument("--publish", action="store_true", required=True)
    args = parser.parse_args()
    if args.action == "build-payload":
        build_payload(args.revision, args.version, args.directory.resolve())
    elif args.action == "prepare":
        prepare(args.plan.resolve(), args.directory.resolve())
    elif args.action == "assemble":
        assemble(args.plan.resolve(), args.directory.resolve())
    elif args.action == "verify":
        verify_set(args.directory.resolve(), load(args.directory / "release-plan.json"))
    else:
        publish(args.directory.resolve())


if __name__ == "__main__":
    main()
