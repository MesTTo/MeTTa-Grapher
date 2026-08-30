"""Purpose: expose direct GIF generation and the optional local structural
editor server through ``python -m pettagrapher``.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=515eb16d4fa16c07e77d8ece48c609dabcaecbc2]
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
    serve_parser.add_argument("--configuration-space", default="&mettagrapher")
    serve_parser.add_argument("--view", choices=("graph", "blocks"))
    serve_autoplay = serve_parser.add_mutually_exclusive_group()
    serve_autoplay.add_argument("--autoplay", dest="autoplay", action="store_true")
    serve_autoplay.add_argument("--no-autoplay", dest="autoplay", action="store_false")
    serve_parser.set_defaults(autoplay=None)
    serve_loop = serve_parser.add_mutually_exclusive_group()
    serve_loop.add_argument("--loop", dest="loop", action="store_true")
    serve_loop.add_argument("--no-loop", dest="loop", action="store_false")
    serve_parser.set_defaults(loop=None)
    serve_parser.add_argument("--max-steps", type=int)
    serve_parser.add_argument("--max-events", type=int)
    serve_pruning = serve_parser.add_mutually_exclusive_group()
    serve_pruning.add_argument("--show-pruned", dest="show_pruned", action="store_true")
    serve_pruning.add_argument("--hide-pruned", dest="show_pruned", action="store_false")
    serve_parser.set_defaults(show_pruned=None)
    gif_parser = commands.add_parser("gif", help="render a MeTTa reduction directly to GIF")
    gif_parser.add_argument("source", help="MeTTa source file, or - for stdin")
    gif_parser.add_argument("-o", "--output", help="output GIF path")
    gif_parser.add_argument(
        "--view",
        choices=("blocks", "graph", "side-by-side"),
    )
    gif_parser.add_argument("--width", type=int)
    gif_parser.add_argument("--frames-per-step", type=int)
    gif_parser.add_argument("--max-frames", type=int)
    gif_parser.add_argument("--max-steps", type=int)
    gif_parser.add_argument("--max-events", type=int)
    gif_pruning = gif_parser.add_mutually_exclusive_group()
    gif_pruning.add_argument("--show-pruned", dest="show_pruned", action="store_true")
    gif_pruning.add_argument("--hide-pruned", dest="show_pruned", action="store_false")
    gif_parser.set_defaults(show_pruned=None)
    gif_parser.add_argument(
        "--scale",
        type=float,
        help="multiply output pixel dimensions, for example --scale 2",
    )
    gif_parser.add_argument("--configuration-space", default="&mettagrapher")
    return parser


def main(argv: list[str] | None = None) -> int:
    """Run the selected direct-render or local-server command."""
    arguments = _parser().parse_args(argv)
    from metta import engine

    if arguments.command == "gif":
        from .raster import write_reduction_gif

        if arguments.source == "-":
            source = sys.stdin.read()
            if arguments.output is None:
                raise ValueError("--output is required when source is read from stdin")
        else:
            source_path = Path(arguments.source)
            source = source_path.read_text(encoding="utf-8")
            if arguments.output is None:
                arguments.output = str(source_path.with_suffix(".gif"))
        options = {
            "space": engine().self,
            "view": arguments.view,
            "max_frames": arguments.max_frames,
            "max_steps": arguments.max_steps,
            "max_events": arguments.max_events,
            "show_pruned": arguments.show_pruned,
            "scale": arguments.scale,
            "settings_space": arguments.configuration_space,
        }
        if arguments.width is not None:
            options["width"] = arguments.width
        if arguments.frames_per_step is not None:
            options["frames_per_step"] = arguments.frames_per_step
        output = write_reduction_gif(arguments.output, source, **options)
        print(output, flush=True)
        return 0
    if arguments.command != "serve":
        raise RuntimeError(f"unhandled command {arguments.command!r}")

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
        configuration_space=arguments.configuration_space,
        autoplay=arguments.autoplay,
        loop=arguments.loop,
        max_steps=arguments.max_steps,
        max_events=arguments.max_events,
        show_pruned=arguments.show_pruned,
        view=arguments.view,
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
