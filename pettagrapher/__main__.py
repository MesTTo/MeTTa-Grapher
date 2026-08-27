"""Purpose: expose the local structural editor server as
``python -m pettagrapher serve``.
Open Obligations:
  To Do: None
  Hacks: None
  Future Enhancements: None
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m pettagrapher")
    commands = parser.add_subparsers(dest="command", required=True)
    serve_parser = commands.add_parser("serve", help="serve the structural editor on localhost")
    serve_parser.add_argument("source", nargs="?", help="optional MeTTa source file")
    serve_parser.add_argument("--host", default="127.0.0.1", choices=("127.0.0.1", "localhost"))
    serve_parser.add_argument("--port", type=int, default=8765)
    serve_parser.add_argument("--title", default="MeTTa editor")
    serve_parser.add_argument("--directive-space", default="&grapher")
    serve_parser.add_argument("--no-autoplay", action="store_true")
    serve_parser.add_argument("--loop", action="store_true")
    return parser


def main(argv: list[str] | None = None) -> int:
    """Parse the command line and block while the editor server runs."""
    arguments = _parser().parse_args(argv)
    if arguments.command != "serve":
        raise RuntimeError(f"unhandled command {arguments.command!r}")
    from metta import engine

    from .server import serve

    source = ""
    if arguments.source is not None:
        source = Path(arguments.source).read_text(encoding="utf-8")
    server = serve(
        engine().self,
        source,
        arguments.title,
        arguments.host,
        arguments.port,
        directive_space=arguments.directive_space,
        autoplay=not arguments.no_autoplay,
        loop=arguments.loop,
    )
    print(server.url, flush=True)
    try:
        threading_event = __import__("threading").Event()
        threading_event.wait()
    except KeyboardInterrupt:
        pass
    finally:
        server.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
