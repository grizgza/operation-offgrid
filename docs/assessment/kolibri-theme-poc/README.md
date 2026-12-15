# Disposable Kolibri theme experiment

This example targets Kolibri 0.19.5. It demonstrates the supported Python theme hook and uses the existing OFFGRID icon assets. It is not a production plugin or a runtime theme synchronization implementation.

The standard-library builder accepts an existing output directory and creates a new wheel without installing it:

```sh
python3 docs/assessment/kolibri-theme-poc/build_wheel.py /tmp
```

In a separate disposable environment, install the wheel without dependencies, use Kolibri's plugin commands to disable the default theme and enable `offgrid_theme`, and restart the isolated server. Set `OFFGRID_THEME_MODE=dark` for the dark startup palette. Keep Kolibri bound to loopback and its home separate from production data. Refer to the [assessment](../../MILESTONE_5H1_KOLIBRI_COMPATIBILITY.md) for observed limitations.

The preview CSS files were applied through Chrome DevTools during assessment. They demonstrate gaps in the native theme on the tested screens. They are global diagnostic overrides and require scoping, accessibility review and an upgrade test before any production use.
