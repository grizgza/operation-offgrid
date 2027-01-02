# REL baseline preparation

The intended baseline is Server 1.0.11 and Companion 1.0.17 (10018).
No new signed artifacts or physical update have been produced. Publication
is not authorized by preparation alone.

The private bridge is from the Moto's previously accepted 1.0.10 revision
`ad31c95dcd881d9461f8c49e41d2ec2efb799c27`. Recheck the actual device
identity, health, SQLite integrity, signing trust and storage before deploying.
Qualify a single-source signed bridge against the retained authenticated
1.0.10 distribution. Update the Companion in place and use the managed
workflow, never the fresh installer, to transition the server. Preserve
data and recovery checkpoints. Do not publish the bridge.

The Mac has approximately 9.13 GiB available, below the 10 GiB starting
threshold for substantial builds. No exception was granted for this task.
Wait for sufficient storage or explicit approval before production building,
signing and physical deployment. Maintain the 5 GiB operational reserve.
No cleanup was performed.

Focused isolated tests cover signed synthetic multi-source updates, ordered
database and JSON configuration migrations, forward recovery and rejection
of invalid packages. These tests do not qualify the actual 1.0.11 signed
artifacts or physical deployment. Future releases must qualify each exact
source and its recovery path before advertising compatibility.
