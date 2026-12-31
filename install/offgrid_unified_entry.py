"""Entry point for the signed Companion's bundled Python zipapp."""
import sys
import offgrid_unified
import offgrid_unified_update
import offgrid_update_prototype
import offgrid_termux_migration_driver

try:
    if len(sys.argv) < 2:
        raise offgrid_unified.Rejected("operation required")
    if sys.argv[1] in ("preflight", "enroll", "enroll-fresh"):
        offgrid_unified.main()
    else:
        offgrid_unified_update.main()
except (offgrid_unified.Rejected, offgrid_update_prototype.UpdateError,
        offgrid_termux_migration_driver.MigrationError,
        offgrid_termux_migration_driver.trust.TrustError, OSError, ValueError) as exc:
    print("OFFGRID operation rejected: " + str(exc), file=sys.stderr)
    sys.exit(1)
