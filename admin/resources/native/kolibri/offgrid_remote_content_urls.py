"""Build canonical upstream URLs for remote Kolibri content storage assets."""

from __future__ import annotations

import re
from urllib.parse import urljoin


_STORAGE_PATH = re.compile(
    r"content/storage/([0-9a-f])/([0-9a-f])/([0-9a-f]{32}(?:-data)?\.[0-9a-z]+)\Z"
)


def canonical_remote_content_url(url, remote_baseurl, deployment_prefix, storage_url_builder):
    """Remove only Kolibri's configured local prefix from canonical storage paths.

    The incoming ``url`` is a decoded local request path after Kolibri has
    authorized its peer and selected a writable content mount. Other dynamic
    paths retain Kolibri's original URL-joining behavior.
    """
    prefix = deployment_prefix.strip("/")
    prefix = f"/{prefix}/" if prefix else "/"

    if prefix != "/" and url.startswith(prefix):
        remote_path = url[len(prefix) :]
        match = _STORAGE_PATH.fullmatch(remote_path)
        if match:
            first, second, filename = match.groups()
            if filename.startswith(first + second):
                return storage_url_builder(filename, baseurl=remote_baseurl)

    return urljoin(remote_baseurl, url.lstrip("/"))
