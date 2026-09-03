"""Purpose: expose direct GIF generation and the optional local structural
editor server through ``python -m pettagrapher``.
[tested: /home/user/Dev/.venv-pypetta/bin/python -m pytest tests/ -q; commit=ddf32421b12b353b375265742044d656a455031f]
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
    serve_parser.add_argument(
        "source",
        nargs="?",
        help="a MeTTa source file, or a directory to browse as a corpus",
    )
    serve_parser.add_argument(
        "--examples",
        help="directory of .metta programs to browse in the editor's sidebar",
    )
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
    serve_parser.add_argument(
        "--min-scale",
        type=float,
        help=(
            "smallest a node may be drawn, as a fraction of its designed size "
            "(default 0.75). A drawing that cannot fit at this size is drawn on "
            "a larger stage rather than shrunk"
        ),
    )
    serve_parser.add_argument(
        "--max-stage-growth",
        type=float,
        help="how far the stage may grow to reach --min-scale, per axis (default 2.5)",
    )
    serve_parser.add_argument("--max-steps", type=int)
    serve_parser.add_argument("--max-events", type=int)
    serve_parser.add_argument("--max-inferences", type=int)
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
    gif_parser.add_argument("--max-inferences", type=int)
    gif_pruning = gif_parser.add_mutually_exclusive_group()
    gif_pruning.add_argument("--show-pruned", dest="show_pruned", action="store_true")
    gif_pruning.add_argument("--hide-pruned", dest="show_pruned", action="store_false")
    gif_parser.set_defaults(show_pruned=None)
    gif_parser.add_argument(
        "--scale",
        type=float,
        help="multiply output pixel dimensions, for example --scale 2",
    )
    gif_parser.add_argument(
        "--min-scale",
        type=float,
        help=(
            "smallest a node may be drawn, as a fraction of its designed size "
            "(default 0.75, which is 9px text). A drawing that cannot fit at "
            "this size is drawn on a larger stage rather than shrunk, so the "
            "image grows with it"
        ),
    )
    gif_parser.add_argument(
        "--max-stage-growth",
        type=float,
        help=(
            "how much larger than the nominal stage the drawing may get while "
            "reaching --min-scale, per axis (default 2.5)"
        ),
    )
    gif_parser.add_argument("--configuration-space", default="&mettagrapher")
    gallery_parser = commands.add_parser(
        "gallery",
        help="render a directory of MeTTa programs to one browsable gallery",
    )
    gallery_parser.add_argument("sources", help="directory holding .metta programs")
    gallery_parser.add_argument(
        "-o", "--output", default="gallery", help="directory to write the gallery into"
    )
    gallery_parser.add_argument("--max-steps", type=int, default=64)
    gallery_parser.add_argument(
        "--timeout",
        type=float,
        default=60.0,
        help="seconds one program may take before it is reported as overrunning",
    )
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
            # What the program's own relative imports resolve against. Reading
            # from stdin there is no file and no directory, and the engine's
            # own default -- the process directory -- is then the right answer.
            "source_directory": None if arguments.source == "-" else source_path.parent,
            "view": arguments.view,
            "max_frames": arguments.max_frames,
            "max_steps": arguments.max_steps,
            "max_events": arguments.max_events,
            "max_inferences": arguments.max_inferences,
            "show_pruned": arguments.show_pruned,
            "scale": arguments.scale,
            "settings_space": arguments.configuration_space,
        }
        if arguments.width is not None:
            options["width"] = arguments.width
        if arguments.frames_per_step is not None:
            options["frames_per_step"] = arguments.frames_per_step
        if arguments.min_scale is not None:
            options["min_scale"] = arguments.min_scale
        if arguments.max_stage_growth is not None:
            options["max_growth"] = arguments.max_stage_growth
        output = write_reduction_gif(arguments.output, source, **options)
        print(output, flush=True)
        return 0
    if arguments.command == "gallery":
        from .gallery import write_gallery

        def report(entry):
            mark = "drew   " if entry.rendered else "refused"
            detail = "" if entry.rendered else f": {entry.refusal}"
            print(f"{mark} {entry.title}{detail}", flush=True)

        entries = write_gallery(
            Path(arguments.sources),
            Path(arguments.output),
            max_steps=arguments.max_steps,
            timeout=arguments.timeout,
            on_result=report,
        )
        drawn = sum(1 for entry in entries if entry.rendered)
        print(
            f"{drawn} of {len(entries)} programs rendered into "
            f"{Path(arguments.output) / 'index.html'}",
            flush=True,
        )
        return 0
    if arguments.command != "serve":
        raise RuntimeError(f"unhandled command {arguments.command!r}")

    from .server import serve

    # A directory is a corpus. Naming one is the short way to say "browse
    # these", and the first program in it opens so the editor is never empty.
    source = ""
    examples = None if arguments.examples is None else Path(arguments.examples)
    if arguments.source is not None:
        given = Path(arguments.source)
        if given.is_dir():
            if examples is not None and examples != given:
                raise ValueError(
                    "serve was given two corpora: "
                    f"{given} as its source and {examples} as --examples"
                )
            examples = given
        else:
            source = given.read_text(encoding="utf-8")
    if source == "" and examples is not None:
        first = next(
            (
                path
                for path in sorted(examples.rglob("*.metta"))
                if "_fixtures" not in path.parts
            ),
            None,
        )
        if first is not None:
            source = first.read_text(encoding="utf-8")
    server = serve(
        engine().self,
        source,
        arguments.title,
        arguments.host,
        arguments.port,
        examples=examples,
        configuration_space=arguments.configuration_space,
        autoplay=arguments.autoplay,
        loop=arguments.loop,
        max_steps=arguments.max_steps,
        max_events=arguments.max_events,
        max_inferences=arguments.max_inferences,
        show_pruned=arguments.show_pruned,
        view=arguments.view,
        min_scale=arguments.min_scale,
        max_stage_growth=arguments.max_stage_growth,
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
