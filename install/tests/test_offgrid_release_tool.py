"""Release planning checks. These tests never sign or publish."""
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "offgrid_release", Path(__file__).resolve().parents[2] / "scripts/offgrid-release.py")
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)


class ReleasePlanTests(unittest.TestCase):
    def setUp(self):
        self.plan = dict(version="1.0.11", companionVersion="1.0.17",
                         revision="b" * 40, sources={"a" * 40: "1.0.10", "c" * 40: "1.0.9"})

    def test_universal_and_fallback_names(self):
        names = release.names(self.plan)
        self.assertEqual(names, ["offgrid-companion-v1.0.17.apk",
                                 "offgrid-v1.0.11-android-arm64.tar.gz",
                                 "offgrid-server-v1.0.11-managed.tar.gz", "SHA256SUMS"])
        self.plan["sources"] = {"a" * 40: "1.0.10"}
        self.plan["sourceSpecificName"] = True
        self.assertEqual(release.names(self.plan)[2], "offgrid-server-v1.0.10-to-v1.0.11-managed.tar.gz")
        self.plan["sourceSpecificName"] = False
        self.plan["legacyDiscoveryName"] = True
        self.assertEqual(release.names(self.plan)[2],
                         "offgrid-managed-aaaaaaaaaaaa-to-bbbbbbbbbbbb-v1.0.11.tar.gz")

    def test_reject_downgrades_and_ambiguous_names(self):
        for changes in (dict(version="1.0.9"), dict(revision="short"),
                        dict(sourceSpecificName=True), dict(legacyDiscoveryName=True)):
            with self.subTest(changes=changes), self.assertRaises(SystemExit):
                release.names(dict(self.plan, **changes))

    def test_public_baseline_has_no_historical_bridge_asset(self):
        baseline = dict(self.plan, sources={}, publicBaseline=True)
        self.assertEqual(release.public_names(baseline), [
            "offgrid-companion-v1.0.17.apk", "offgrid-v1.0.11-android-arm64.tar.gz", "SHA256SUMS"])
        with self.assertRaises(SystemExit):
            release.names(dict(baseline, sources=self.plan["sources"]))

    def test_generated_notes_link_baseline_assets(self):
        baseline = dict(self.plan, sources={}, publicBaseline=True, highlights=["Simpler setup"])
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            for name in release.public_names(baseline)[:2]:
                (folder / name).write_bytes(b"fixture")
            notes = release.release_notes(baseline, folder)
            self.assertIn("/v1.0.11/offgrid-companion-v1.0.17.apk", notes)
            self.assertIn("Simpler setup", notes)
            self.assertNotIn("{serverVersion}", notes)
            self.assertNotIn("Already using OFFGRID?", notes)
            self.assertNotIn("managed update", notes.lower())
            self.assertIn("<details>", notes)
            self.assertIn("command-center-dark.webp", notes)

    def test_update_guidance_only_for_public_managed_updates(self):
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            for name in release.public_names(self.plan)[:2]:
                (folder / name).write_bytes(b"fixture")
            notes = release.release_notes(self.plan, folder)
            self.assertIn("## Already using OFFGRID?", notes)

    def test_assemble_reuses_signed_baseline_without_signing(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            apk, fresh = root / "apk", root / "fresh"
            apk.write_bytes(b"apk")
            fresh.write_bytes(b"fresh")
            plan = dict(self.plan, sources={}, publicBaseline=True, companionVersionCode=10018,
                        companionApk="apk", companionSha256=release.digest(apk),
                        signedFresh="fresh", freshSha256=release.digest(fresh))
            path = root / "plan.json"
            path.write_text(json.dumps(plan))
            with patch.object(release, "verify_apk"), patch.object(release, "verify_set") as verify, \
                    patch.object(release.shutil, "disk_usage") as usage:
                usage.return_value.free = 20 * 1024**3
                release.assemble(path, root / "release")
            self.assertTrue(verify.called)
            sums = (root / "release/SHA256SUMS").read_text()
            self.assertEqual(len(sums.splitlines()), 2)

    def test_public_verification_streams_and_rejects_changed_assets(self):
        tags = ("v1.0.11", "companion-v1.0.17")
        assets = release.names(self.plan)
        base = f"https://github.com/{release.REPO}/releases/download/"
        catalog = []
        responses = {}
        for tag, subset in ((tags[0], assets), (tags[1], assets[:1])):
            entries = []
            for name in subset:
                url = base + tag + "/" + name
                entries.append(dict(name=name, browser_download_url=url))
                responses[url] = name.encode()
            catalog.append(dict(tag_name=tag, draft=False, prerelease=False, assets=entries))
        endpoint = f"https://api.github.com/repos/{release.REPO}/releases"
        responses[endpoint + "?per_page=100"] = json.dumps(catalog).encode()
        responses[endpoint + "/latest"] = json.dumps(catalog[0]).encode()
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            for name in assets:
                (folder / name).write_bytes(name.encode())
            with patch.object(release, "public_request", side_effect=lambda url: io.BytesIO(responses[url])):
                release.verify_public(folder, self.plan, tags)
                responses[base + tags[0] + "/" + assets[1]] = b"changed"
                with self.assertRaises(SystemExit):
                    release.verify_public(folder, self.plan, tags)


if __name__ == "__main__":
    unittest.main()
