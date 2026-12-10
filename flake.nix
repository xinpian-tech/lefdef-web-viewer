{
  description = "LEF/DEF Viewer — Static React + Vite + Tailwind CSS EDA Layout Studio";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixpkgs-unstable";
  };

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
      eachSystem = f: nixpkgs.lib.genAttrs systems (system: f system nixpkgs.legacyPackages.${system});
    in
    {
      devShells = eachSystem (system: pkgs:
        let
          isLinux = pkgs.stdenv.hostPlatform.isLinux;
        in
        {
          default = pkgs.mkShell {
            name = "lefdef-viewer-dev";

            packages = with pkgs; [
              nodejs
              esbuild
              prefetch-npm-deps
              python3
            ] ++ pkgs.lib.optionals isLinux [
              chromium
            ];

            shellHook = ''
              export ESBUILD_BINARY_PATH="${pkgs.esbuild}/bin/esbuild"
              export PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
            '' + pkgs.lib.optionalString isLinux ''
              export NIX_LD="${pkgs.stdenv.cc.bintools.dynamicLinker}"
              export NIX_LD_LIBRARY_PATH="${pkgs.lib.makeLibraryPath [
                pkgs.stdenv.cc.cc.lib
                pkgs.zlib
              ]}"
              export CHROMIUM_PATH="${pkgs.chromium}/bin/chromium"
            '';
          };
        });

      packages = eachSystem (system: pkgs:
        let
          staticBundle = pkgs.buildNpmPackage {
            pname = "lefdef-viewer";
            version = "1.0.0";
            src = pkgs.lib.cleanSource ./.;

            npmDepsHash = "sha256-otDqp2s5vU05Glz6BDmGJlEcEeRjTme18glfw9uz3R4=";

            nativeBuildInputs = [ pkgs.esbuild ];

            env = {
              ESBUILD_BINARY_PATH = "${pkgs.esbuild}/bin/esbuild";
              PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = "1";
            };

            preBuild = ''
              export LD_LIBRARY_PATH="${pkgs.lib.makeLibraryPath [
                pkgs.stdenv.cc.cc.lib
                pkgs.zlib
              ]}''${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
            '';

            npmBuildScript = "build";

            doCheck = true;
            checkPhase = ''
              runHook preCheck
              export LD_LIBRARY_PATH="${pkgs.lib.makeLibraryPath [
                pkgs.stdenv.cc.cc.lib
                pkgs.zlib
              ]}''${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
              npm run test
              runHook postCheck
            '';

            installPhase = ''
              runHook preInstall
              mkdir -p $out
              cp -r dist/* $out/
              runHook postInstall
            '';

            meta = with pkgs.lib; {
              description = "Pure static React + Vite + Tailwind CSS LEF/DEF layout viewer";
              license = licenses.mit;
              platforms = platforms.all;
            };
          };
        in
        {
          default = staticBundle;
          static = staticBundle;
        });

      apps = eachSystem (system: pkgs:
        let
          serveScript = pkgs.writeShellApplication {
            name = "lefdef-viewer-serve";
            runtimeInputs = [ pkgs.python3 ];
            text = ''
              PORT="''${PORT:-4173}"
              echo "Serving static LEF/DEF Viewer at http://127.0.0.1:$PORT"
              exec python3 -m http.server "$PORT" --directory "${self.packages.${system}.default}"
            '';
          };
        in
        {
          default = {
            type = "app";
            program = "${serveScript}/bin/lefdef-viewer-serve";
          };
        });

      checks = eachSystem (system: _pkgs: {
        build = self.packages.${system}.default;
      });
    };
}
