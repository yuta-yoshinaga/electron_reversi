const path = require("node:path");
const appPackage = require("./docs/package.json");
const toolsPackage = require("./package.json");

function options(version, platform, arch) {
    if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version)) {
        throw new Error("Invalid version");
    }
    const architectures = {
        win32: ["x64"],
        linux: ["x64"],
        darwin: ["x64", "arm64"],
    };
    if (!Object.hasOwn(architectures, platform) || !architectures[platform].includes(arch)) {
        throw new Error("Invalid platform");
    }
    const result = {
        name: appPackage.name,
        dir: path.join(__dirname, "docs"),
        out: __dirname,
        platform,
        arch,
        electronVersion: toolsPackage.devDependencies.electron,
        overwrite: true,
        asar: false,
        appVersion: version,
        sanitizePackageJson: [(manifest) => ({ ...manifest, version })],
        appCopyright: `Copyright (C) 2017 ${appPackage.author}.`,
    };
    if (platform === "win32") {
        result.icon = path.join(__dirname, "docs/local/icon.ico");
        result.win32metadata = {
            CompanyName: "Y.Y Magic",
            FileDescription: appPackage.name,
            OriginalFilename: `${appPackage.name}.exe`,
            ProductName: appPackage.name,
            InternalName: appPackage.name,
        };
    } else if (platform === "darwin") {
        result.icon = path.join(__dirname, "installer/icon.icns");
        result.appBundleId = "io.github.yuta-yoshinaga.reversi";
        result.appCategoryType = "public.app-category.board-games";
    }
    return result;
}

module.exports = { options };

async function build(version, platform, arch) {
    const { packager } = await import("@electron/packager");
    const appPaths = await packager(options(version, platform, arch));
    console.log(`Done: ${appPaths}`);
}

if (require.main === module) {
    build(process.argv[2], process.argv[3], process.argv[4]).catch((error) => {
        console.error(error);
        process.exitCode = 1;
    });
}
