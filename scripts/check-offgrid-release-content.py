#!/usr/bin/env python3
"""Check production payloads and signed envelopes for private key material."""
import argparse
import re
import tarfile

PRIVATE = re.compile(rb"(?m)^(?:-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|PuTTY-User-Key-File-[0-9]+:)")


def inspect_payload(stream):
    findings = []
    count = 0
    with tarfile.open(fileobj=stream, mode="r|gz") as payload:
        for member in payload:
            if not member.isfile():
                continue
            count += 1
            if "/node_modules/ssh2/test/" in "/" + member.name:
                findings.append(member.name + " (SSH2 test suite)")
                continue
            source = payload.extractfile(member)
            tail = b""
            while True:
                block = source.read(1024 * 1024)
                if not block:
                    break
                data = tail + block
                # Preserve line boundaries when checking a chunk boundary.
                if PRIVATE.search(data):
                    findings.append(member.name + " (private key header)")
                    break
                tail = data[-128:]
    return count, findings


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kind", choices=("payload", "fresh", "managed"))
    parser.add_argument("archive")
    args = parser.parse_args()
    if args.kind == "payload":
        with open(args.archive, "rb") as stream:
            count, findings = inspect_payload(stream)
    else:
        result = None
        with tarfile.open(args.archive, "r|gz") as archive:
            for member in archive:
                name = member.name.rsplit("/", 1)[-1]
                expected = "offgrid-android-arm64.tar.gz" if args.kind == "fresh" else "payload.tar.gz"
                if name == expected and member.isfile():
                    if result is not None:
                        raise SystemExit("Duplicate payload")
                    result = inspect_payload(archive.extractfile(member))
        if result is None:
            raise SystemExit("Missing payload")
        count, findings = result
    print(f"{count} files inspected, {len(findings)} findings")
    for finding in findings:
        print(finding)
    if findings:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
