import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

TOOL = Path(__file__).resolve().parents[1] / 'offgrid-recovery-kit.py'


class KitTests(unittest.TestCase):
    def test_exercise_excludes_production_state(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / 'source'
            source.mkdir()
            (source / 'public').write_bytes(b'public')
            (source / 'private').write_bytes(b'secret')
            def entry(name, profiles, sensitive=False):
                data = (source / name).read_bytes()
                return dict(path=name, bytes=len(data), sha256=hashlib.sha256(data).hexdigest(),
                            requiredFor=profiles, sensitive=sensitive)
            manifest = root / 'manifest.json'
            manifest.write_text(json.dumps(dict(format='offgrid-recovery-kit-v1', artifacts=[
                entry('public', ['exercise', 'full']), entry('private', ['full'], True)])))
            args = ['python3', str(TOOL), 'stage', '--root', str(source), '--manifest', str(manifest)]
            result = subprocess.run(args + ['--profile', 'exercise', '--destination', str(root / 'exercise')],
                                    capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertTrue((root / 'exercise/public').is_file())
            self.assertFalse((root / 'exercise/private').exists())
            result = subprocess.run(args + ['--profile', 'full', '--destination', str(root / 'full')],
                                    capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse((root / 'full').exists())

    def test_verified_staging_and_refusal(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / 'source'
            source.mkdir()
            (source / 'file').write_bytes(b'fixture')
            entry = dict(path='file', sha256=hashlib.sha256(b'fixture').hexdigest(), bytes=7, requiredFor=['core', 'full'])
            manifest = root / 'manifest.json'

            def run(action, destination=None):
                manifest.write_text(json.dumps(dict(format='offgrid-recovery-kit-v1', artifacts=[entry])))
                args = ['python3', str(TOOL), action, '--root', str(source), '--manifest', str(manifest), '--profile', 'core']
                if destination:
                    args += ['--destination', str(destination)]
                return subprocess.run(args, capture_output=True, text=True)

            dest = root / 'kit'
            self.assertEqual(run('stage', dest).returncode, 0)
            self.assertEqual((dest / 'file').read_bytes(), b'fixture')
            self.assertNotEqual(run('stage', dest).returncode, 0)
            entry['sha256'] = '0' * 64
            self.assertNotEqual(run('stage', root / 'bad').returncode, 0)
            self.assertFalse((root / 'bad').exists())
            entry['sha256'] = None
            self.assertNotEqual(run('verify').returncode, 0)
            entry['sha256'] = hashlib.sha256(b'fixture').hexdigest()
            entry['sensitive'] = True
            self.assertNotEqual(run('stage', root / 'plaintext').returncode, 0)
            self.assertFalse((root / 'plaintext').exists())
            entry['sensitive'] = False
            entry['path'] = '../file'
            self.assertNotEqual(run('verify').returncode, 0)
            (source / 'link').symlink_to(root)
            entry['path'] = 'link/manifest.json'
            self.assertNotEqual(run('verify').returncode, 0)


if __name__ == '__main__':
    unittest.main()
