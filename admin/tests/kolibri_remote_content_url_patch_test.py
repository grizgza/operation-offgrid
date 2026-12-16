import importlib.util
import hashlib
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path


RESOURCE = Path(__file__).parents[1] / "resources/native/kolibri"
SPEC = importlib.util.spec_from_file_location(
    "offgrid_remote_content_urls", RESOURCE / "offgrid_remote_content_urls.py"
)
MODULE = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(MODULE)
PATCH_SPEC = importlib.util.spec_from_file_location(
    "patch_remote_content_urls", RESOURCE / "patch_remote_content_urls.py"
)
PATCHER = importlib.util.module_from_spec(PATCH_SPEC)
assert PATCH_SPEC and PATCH_SPEC.loader
PATCH_SPEC.loader.exec_module(PATCHER)


def storage_url(filename, baseurl=None):
    from urllib.parse import urljoin

    return urljoin(baseurl, f"content/storage/{filename[0]}/{filename[1]}/{filename}")


class CanonicalRemoteContentUrlTest(unittest.TestCase):
    def url(self, path, base="https://studio.learningequality.org/", prefix="/kolibri/"):
        return MODULE.canonical_remote_content_url(path, base, prefix, storage_url)

    def test_prefixed_storage_request_maps_to_canonical_upstream_url(self):
        self.assertEqual(
            self.url("/kolibri/content/storage/9/9/993ce0c1396351e42304404e469b4ccb.jpg"),
            "https://studio.learningequality.org/content/storage/9/9/993ce0c1396351e42304404e469b4ccb.jpg",
        )

    def test_remote_origin_path_prefix_is_preserved(self):
        self.assertEqual(
            self.url(
                "/kolibri/content/storage/7/e/7e2b4a5435fa8387c0e7954f0de64a55.mp3",
                "https://content.example/library/",
            ),
            "https://content.example/library/content/storage/7/e/7e2b4a5435fa8387c0e7954f0de64a55.mp3",
        )

    def test_root_deployment_retains_existing_canonical_behavior(self):
        self.assertEqual(
            self.url(
                "/content/storage/9/9/993ce0c1396351e42304404e469b4ccb.jpg",
                prefix="/",
            ),
            "https://studio.learningequality.org/content/storage/9/9/993ce0c1396351e42304404e469b4ccb.jpg",
        )

    def test_only_checksum_consistent_storage_paths_are_canonicalized(self):
        malformed = (
            "/kolibri/content/storage/9/9/993ce0c1396351e42304404e469b4ccb.jpg/extra",
            "/kolibri/content/storage/0/9/993ce0c1396351e42304404e469b4ccb.jpg",
            "/kolibri/content/databases/channel.sqlite3",
        )
        for path in malformed:
            with self.subTest(path=path):
                self.assertIn(
                    "/kolibri/", self.url(path),
                    "unrecognized local routes must keep the existing fallback behavior",
                )

    def test_non_hexadecimal_storage_filename_is_not_rewritten(self):
        path = "/kolibri/content/storage/9/9/not-a-checksum.jpg"
        self.assertEqual(self.url(path), "https://studio.learningequality.org/" + path.lstrip("/"))


class VersionPinnedPatcherTest(unittest.TestCase):
    method = '''    def get_streaming_static_file(self, url, remote_baseurl):
        return StreamingStaticFile(
            os.path.join(local_dir, path),
            headers.items(),
            urljoin(remote_baseurl, url.lstrip("/")),
        )
'''
    source = (
        "from kolibri.core.discovery.utils.network.client import NetworkClient\n"
        + method
    )

    def test_source_patch_is_narrow_and_repeatable(self):
        patched = PATCHER.patch_source(self.source)
        self.assertIn("canonical_remote_content_url(", patched)
        self.assertIn("URL_PATH_PREFIX", patched)
        self.assertNotIn('urljoin(remote_baseurl, url.lstrip("/")),', patched)
        self.assertEqual(PATCHER.patch_source(patched), patched)

    def test_apply_requires_pinned_version_and_method_fingerprint(self):
        with tempfile.TemporaryDirectory() as directory:
            env = Path(directory) / "venv"
            package = env / "lib/python3.14/site-packages"
            info = package / "kolibri-0.20.0b1.dist-info"
            module = package / "kolibri/utils/kolibri_whitenoise.py"
            info.mkdir(parents=True)
            module.parent.mkdir(parents=True)
            (info / "METADATA").write_text("Name: kolibri\nVersion: 0.20.0b1\n")
            module.write_text(self.source)
            method_hash = PATCHER._method_digest(self.source)
            with patch.object(PATCHER, "EXPECTED_METHOD_SHA256", method_hash):
                result = PATCHER.apply(env, RESOURCE / "offgrid_remote_content_urls.py")
                self.assertIn("patch applied", result)
                self.assertTrue(module.with_name("kolibri_whitenoise.py.offgrid-original").exists())
                self.assertTrue((module.parent / "offgrid_remote_content_urls.py").exists())
                self.assertIn("canonical_remote_content_url(", module.read_text())
                self.assertIn("already applied", PATCHER.apply(env, RESOURCE / "offgrid_remote_content_urls.py"))

    def test_apply_rejects_unreviewed_versions_without_mutation(self):
        with tempfile.TemporaryDirectory() as directory:
            env = Path(directory) / "venv"
            package = env / "lib/python3.14/site-packages"
            info = package / "kolibri-0.21.0.dist-info"
            module = package / "kolibri/utils/kolibri_whitenoise.py"
            info.mkdir(parents=True)
            module.parent.mkdir(parents=True)
            (info / "METADATA").write_text("Name: kolibri\nVersion: 0.21.0\n")
            module.write_text(self.source)
            with self.assertRaisesRegex(ValueError, "not approved"):
                PATCHER.apply(env, RESOURCE / "offgrid_remote_content_urls.py")
            self.assertEqual(module.read_text(), self.source)

    def test_clone_preserves_dependencies_and_relocates_launcher_before_patching_copy(self):
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            source = base / "venv-existing"
            target = base / "venv-staged"
            package = source / "lib/python3.14/site-packages"
            info = package / "kolibri-0.20.0b1.dist-info"
            module = package / "kolibri/utils/kolibri_whitenoise.py"
            info.mkdir(parents=True)
            module.parent.mkdir(parents=True)
            (info / "METADATA").write_text("Name: kolibri\nVersion: 0.20.0b1\n")
            module.write_text(self.source)
            (package / "dependency-marker.txt").write_text("retain installed dependency tree")
            binary = source / "bin"
            binary.mkdir()
            (binary / "python").write_text("interpreter placeholder")
            launcher = binary / "kolibri"
            launcher.write_text(f"#!{source.resolve()}/bin/python\nprint('Kolibri')\n")
            method_hash = PATCHER._method_digest(self.source)
            with patch.object(PATCHER, "EXPECTED_METHOD_SHA256", method_hash):
                result = PATCHER.clone_environment(source, target, RESOURCE / "offgrid_remote_content_urls.py")
            self.assertIn("Cloned Kolibri 0.20.0b1 runtime", result)
            self.assertEqual((target / "bin/kolibri").read_text().splitlines()[0], f"#!{target}/bin/python")
            self.assertTrue((target / "lib/python3.14/site-packages/dependency-marker.txt").exists())
            self.assertIn("canonical_remote_content_url(", (target / "lib/python3.14/site-packages/kolibri/utils/kolibri_whitenoise.py").read_text())
            self.assertEqual(module.read_text(), self.source)
            with self.assertRaisesRegex(ValueError, "overwrite"):
                PATCHER.clone_environment(source, target, RESOURCE / "offgrid_remote_content_urls.py")


if __name__ == "__main__":
    unittest.main()
