{
  description = "Checkpoint — a tactile, local-first habit tracker built with Rust, Tauri, Tailwind CSS and shadcn/ui.";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.11";
  };

  outputs =
    { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
      ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f (import nixpkgs { inherit system; }));
      version = "0.1.0";
    in
    {
      packages = forAllSystems (
        pkgs:
        let
          inherit (pkgs) lib;
          pname = "checkpoint";

          # Only the files the frontend build actually needs.
          frontendSrc = lib.fileset.toSource {
            root = ./.;
            fileset = lib.fileset.unions [
              ./package.json
              ./package-lock.json
              ./index.html
              ./vite.config.ts
              ./tsconfig.json
              ./public
              ./src
            ];
          };

          # Vite + React + Tailwind, built offline with dependencies from package-lock.json.
          frontend = pkgs.buildNpmPackage {
            pname = "${pname}-frontend";
            inherit version;
            src = frontendSrc;
            npmDeps = pkgs.importNpmLock { npmRoot = ./.; };
            npmConfigHook = pkgs.importNpmLock.npmConfigHook;
            npmBuildScript = "build";
            installPhase = ''
              runHook preInstall
              mkdir -p $out
              cp -r dist/. $out/
              runHook postInstall
            '';
          };

          # Only the files the Rust build needs.
          backendSrc = lib.fileset.toSource {
            root = ./.;
            fileset = lib.fileset.unions [
              ./src-tauri/Cargo.toml
              ./src-tauri/Cargo.lock
              ./src-tauri/build.rs
              ./src-tauri/tauri.conf.json
              ./src-tauri/capabilities
              ./src-tauri/icons
              ./src-tauri/src
            ];
          };

          linuxInputs = with pkgs; [
            webkitgtk_4_1
            gtk3
            libsoup_3
            librsvg
            openssl
            sqlite
            glib-networking
            gdk-pixbuf
            cairo
            pango
            atk
            graphene
            harfbuzz
            libGL
          ];
        in
        {
          default = pkgs.rustPlatform.buildRustPackage {
            pname = pname;
            inherit version;
            src = backendSrc;
            cargoRoot = "src-tauri";
            buildAndTestSubdir = "src-tauri";
            cargoLock.lockFile = ./src-tauri/Cargo.lock;
            # Embed the frontend in the binary instead of pointing at the Vite dev server.
            buildFeatures = [ "custom-protocol" ];
            doCheck = false;

            nativeBuildInputs = with pkgs; [
              pkg-config
              wrapGAppsHook4
            ];
            buildInputs = linuxInputs;

            # Tauri embeds the frontend at compile time (frontendDist: ../dist).
            preBuild = ''
              mkdir -p dist
              cp -r ${frontend}/. dist/
            '';

            postInstall = ''
              install -Dm644 ${./src-tauri/icons/icon.png} $out/share/icons/hicolor/512x512/apps/checkpoint.png
              install -Dm644 ${./packaging/dev.checkpoint.habits.desktop} $out/share/applications/dev.checkpoint.habits.desktop
            '';

            meta = {
              description = "A tactile, local-first habit tracker built with Rust and Tauri";
              license = lib.licenses.mit;
              mainProgram = "checkpoint";
              platforms = lib.platforms.linux;
            };
          };
        }
      );

      apps = forAllSystems (
        pkgs:
        let
          app = self.packages.${pkgs.stdenv.hostPlatform.system}.default;
        in
        {
          default = {
            type = "app";
            program = pkgs.lib.getExe app;
          };
        }
      );

      devShells = forAllSystems (
        pkgs:
        let
          inherit (pkgs) lib;
        in
        {
          default = pkgs.mkShell {
            name = "checkpoint";

            packages =
              with pkgs;
              [
                rustc
                cargo
                rustfmt
                clippy
                cargo-tauri
                nodejs_24
                pkg-config
                wrapGAppsHook4
              ]
              ++ (with pkgs; [
                webkitgtk_4_1
                gtk3
                libsoup_3
                librsvg
                openssl
                glib-networking
                gdk-pixbuf
                cairo
                pango
                atk
                graphene
                harfbuzz
                libGL
              ]);

            env = {
              RUST_SRC_PATH = "${pkgs.rustPlatform.rustLibSrc}";
            };

            shellHook = ''
              echo ""
              echo "  checkpoint — dev shell"
              echo "  ──────────────────────────────────────────────────────"
              echo "  Web preview (demo data):  npm run dev"
              echo "  Desktop app (Tauri):      npm run tauri dev"
              echo "  Tests:                    npm test && (cd src-tauri && cargo test)"
              echo "  Release build via Nix:    nix build .#"
              echo ""
            '';
          };
        }
      );

      formatter = forAllSystems (pkgs: pkgs.nixfmt);
    };
}
