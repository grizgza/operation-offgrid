import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

SCRIPT = Path(__file__).resolve().parents[1] / 'build-offgrid-termux-closure.py'
try:
    spec = importlib.util.spec_from_file_location('termux_closure', SCRIPT)
    closure = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(closure)
except ModuleNotFoundError:
    closure = None


@unittest.skipIf(closure is None, 'Build-time PGPy and python-debian are required')
class ClosureTests(unittest.TestCase):
    def test_dependencies_and_alternatives(self):
        packages = {
            'app': {'Version': '1', 'Depends': 'missing | lib (>= 2), helper'},
            'lib': {'Version': '2.1'},
            'helper': {'Version': '1', 'Pre-Depends': 'lib (>= 2)'},
            'base': {'Version': '1', 'Essential': 'yes'},
        }
        with patch.object(closure, 'ROOTS', ['app']):
            self.assertEqual(set(closure.closure(packages)), set(packages))
            packages['lib']['Version'] = '1'
            with self.assertRaisesRegex(ValueError, 'Unresolved dependency'):
                closure.closure(packages)

    def test_debian_version_comparison(self):
        self.assertTrue(closure.satisfies('1:2.0-1', ('>=', '2.9')))
        self.assertFalse(closure.satisfies('1.9', ('>=', '2.0')))


if __name__ == '__main__':
    unittest.main()
