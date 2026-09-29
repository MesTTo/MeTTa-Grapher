# MeTTa-Examples

The corpus-derived programs in `examples/` adapt
[MesTTo/MeTTa-Examples at 1e42d9bba48d6585368f23ede7d4808a56fe1cce](https://github.com/MesTTo/MeTTa-Examples/tree/1e42d9bba48d6585368f23ede7d4808a56fe1cce).
Each program and the [provenance table](examples/README.md) identify the pinned
source and its adaptations. The corpus's [Apache-2.0 license](examples/MeTTa-Examples.LICENSE),
[NOTICE](examples/MeTTa-Examples.NOTICE) and [ORIGINS.tsv](examples/MeTTa-Examples.ORIGINS.tsv)
are copied from that commit. The NOTICE preserves PeTTa's MIT notice for the
programs the origins table attributes to PeTTa.

# MeTTa-LSP formatter and MeTTaScript reader

`src/workspace/format/formatMetta.ts` and `doc.ts` are copied, with the
author's leave, from
[MesTTo/MeTTa-LSP at 657a4eeeea0a29dffcecbae05d7f19c18eaee8a8](https://github.com/MesTTo/MeTTa-LSP/tree/657a4eeeea0a29dffcecbae05d7f19c18eaee8a8/src/formatter),
under Apache-2.0, whose text is [examples/MeTTa-Examples.LICENSE](examples/MeTTa-Examples.LICENSE);
`formatMetta.ts` differs only in its import. `src/workspace/format/cst.ts`
adapts `packages/core/src/cst.ts` and the lexical helpers it imports from
[MesTTo/MeTTaScript at 5252e560329d6c8268e581386d7544847748a288](https://github.com/MesTTo/MeTTaScript/tree/5252e560329d6c8268e581386d7544847748a288/packages/core/src),
under MIT, Copyright (c) 2026 MesTTo, keeping each node's kind where the
original built its atom. Each file keeps its SPDX lines.

# Octicons GitHub mark

The GitHub mark in src/workspace/icons.ts is from primer/octicons,
commit 90af1f14984832de34e94b2d530043fbcf85eb7f.

MIT License

Copyright (c) 2026 GitHub Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.


# Lucide icons

The stroked icons in src/workspace/icons.ts come from lucide-icons/lucide,
commit 94e4cb9d9db5907053ebf3636a97c45529cf776b.

ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.


# gifenc

The GIF encoder bundled into workspace.js is gifenc 1.0.3,
https://github.com/mattdesl/gifenc.

The MIT License (MIT)
Copyright (c) 2017 Matt DesLauriers

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE
OR OTHER DEALINGS IN THE SOFTWARE.



# Mediabunny

The video encoder bundled into workspace-video.js is Mediabunny 1.61.0,
https://github.com/Vanilagy/mediabunny, unmodified. Its Source Code Form is at
https://github.com/Vanilagy/mediabunny/tree/v1.61.0 and in the npm package
`mediabunny@1.61.0`.

Copyright (c) Vanilagy and contributors.

This Source Code Form is subject to the terms of the Mozilla Public License,
v. 2.0. If a copy of the MPL was not distributed with this file, You can obtain
one at https://mozilla.org/MPL/2.0/.



# string-width, get-east-asian-width, strip-ansi and ansi-regex

The text measure bundled into workspace.js and mettagrapher.js is string-width
8.3.0, https://github.com/sindresorhus/string-width, with the packages it
depends on: get-east-asian-width 1.7.0,
https://github.com/sindresorhus/get-east-asian-width; strip-ansi 7.2.0,
https://github.com/chalk/strip-ansi; and ansi-regex 6.3.0,
https://github.com/chalk/ansi-regex. Each carries this licence:

MIT License

Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.



# TSMeTTa

workspace-worker.js bundles the browser build of TSMeTTa 0.0.1-alpha.2,
https://github.com/MesTTo/TSMeTTa, Copyright 2026 MesTTo, licensed under the
Apache License, Version 2.0. The engine and libraries it runs, under
_runtime/engine and _runtime/lib, carry their own LICENSE (the Apache License
2.0 text) and NOTICE files, which include PeTTa's MIT notice.

_runtime/wasm/swipl-web.wasm and swipl-web.data are SWI-Prolog 10.1.14 compiled
to WebAssembly, as TSMeTTa ships it. Its licence, as TSMeTTa gives it beside its
own copy of the build (_host/LICENSE in the tsmetta package), follows.

## SWI-Prolog copyright status

SWI-Prolog is covered by the Simplified BSD license:

    Redistribution and use in source and binary forms, with or without
    modification, are permitted provided that the following conditions
    are met:

    1. Redistributions of source code must retain the above copyright
       notice, this list of conditions and the following disclaimer.

    2. Redistributions in binary form must reproduce the above copyright
       notice, this list of conditions and the following disclaimer in
       the documentation and/or other materials provided with the
       distribution.

    THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
    "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
    LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS
    FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE
    COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT,
    INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING,
    BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
    LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
    CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT
    LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN
    ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
    POSSIBILITY OF SUCH DAMAGE.

SWI-Prolog's own license/0 names no further component in this build.
TSMeTTa's `_host/README.md` says the build also links SWI-Prolog's archive,
utf8proc and yaml packages and clib's uuid binding, over zlib 1.3.2,
PCRE2 10.48, libarchive, utf8proc 2.10.0, libyaml 0.2.5 and OSSP UUID. The
package ships no notice for those libraries.


# Monaspace

The seven typefaces in fonts/ are GitHub Next's Monaspace, release v1.400
(tag v1.400, commit f31794b6e9e65698a062262e2f826f679dcb7070), copied
unmodified from the release's monaspace-static-v1.400.zip:

    0daf2cd6cbd780b1a9426cb25c17e80f22844051f988a5133ad54b2751b0b8af  MonaspaceNeon-Regular.otf
    a7e654dc999fc368bf9721f9c1369606503b3ce278874b1aa161e6ee6c1706ad  MonaspaceArgon-Regular.otf
    59535a868f21a992ff2c86daea6927ed255d1dbf77aac022491fa77d63732345  MonaspaceXenon-Regular.otf
    badc7671caab45646fae5665c307c99fe87efc5e99a5e5b54246de0cdb27b30f  MonaspaceRadon-Italic.otf
    22b144cf8308b1ad78cd3c56d9a5d3aa939d51efe293b65898c18504a527c87e  MonaspaceRadon-Bold.otf
    eb8fcc2eb3fef3a8c1f5428e52379fc9badede6eb1f08c4f6d152fc496965e92  MonaspaceKrypton-Regular.otf
    e5003e900643f1661fac362e71fd8be6ad04c0ff22af6ccf73a85c56235cf463  MonaspaceKrypton-Bold.otf

Copyright (c) 2023, GitHub https://github.com/githubnext/monaspace
with Reserved Font Name "Monaspace", including subfamilies: "Argon", "Neon",
"Xenon", "Radon", and "Krypton".

They are licensed under the SIL Open Font License, Version 1.1, whose full
text is fonts/LICENSE, beside them. Because the names are reserved, the files
are shipped as released and never subset or otherwise changed; a document this
package writes carries a face whole.
