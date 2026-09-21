const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const scanDirs = [path.join(root, "app"), path.join(root, "components")];
const exts = [".tsx", ".ts", ".jsx", ".js"];

function walk(dir, cb) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach((d) => {
    const full = path.join(dir, d.name);
    if (d.isDirectory()) return walk(full, cb);
    cb(full);
  });
}

function processFile(file) {
  if (!exts.includes(path.extname(file))) return;
  let src = fs.readFileSync(file, "utf8");
  let original = src;

  // Replace imports
  src = src.replace(
    /import\s*\{\s*useNavigation\s*\}\s*from\s*['\"]@react-navigation\/native['\"];?/g,
    "import { useRouter } from 'expo-router';",
  );

  // If file imports useRoute, replace to useLocalSearchParams
  src = src.replace(
    /import\s*\{([^}]*?)useRoute([^}]*?)\}\s*from\s*['\"]@react-navigation\/native['\"];?/g,
    (m, a, b) => {
      const rest = (a + b).replace(/,+/g, ",").replace(/^,|,$/g, "");
      const items = rest
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((i) => {
          if (i === "useRoute") return "useLocalSearchParams";
          return i;
        });
      // ensure useRouter imported
      if (!items.includes("useRouter")) items.unshift("useRouter");
      return `import { ${items.join(", ")} } from 'expo-router';`;
    },
  );

  // Simple: replace useRoute import line if it exists alone
  src = src.replace(
    /import\s*\{\s*useRoute\s*\}\s*from\s*['\"]@react-navigation\/native['\"];?/g,
    "import { useLocalSearchParams } from 'expo-router';",
  );

  // Replace const navigation = useNavigation(); -> const router = useRouter();
  src = src.replace(
    /const\s+(?:navigation|nav|navRef)\s*=\s*useNavigation\s*\(\s*\)\s*;?/g,
    "const router = useRouter();",
  );

  // Replace const route = useRoute(); -> const params = useLocalSearchParams();
  src = src.replace(
    /const\s+route\s*=\s*useRoute\s*\(\s*\)\s*;?/g,
    "const params = useLocalSearchParams();",
  );

  // Replace navigation.navigate("X", { ... }) patterns
  src = src.replace(
    /navigation\.navigate\(\s*['\"]([A-Za-z0-9_\-\/]+)['\"]\s*,\s*([^)]*)\)/g,
    (m, p1, p2) => {
      return `router.push({ pathname: '/${p1}', params: ${p2.trim() || "{}"} })`;
    },
  );

  // navigation.navigate('X') without params
  src = src.replace(
    /navigation\.navigate\(\s*['\"]([A-Za-z0-9_\-\/]+)['\"]\s*\)/g,
    (m, p1) => `router.push({ pathname: '/${p1}' })`,
  );

  // navigation.goBack()
  src = src.replace(/navigation\.goBack\(\s*\)/g, "router.back()");

  // navigation?.navigate?.('X', params)
  src = src.replace(
    /navigation\?\.navigate\?\.\(\s*['\"]([A-Za-z0-9_\-\/]+)['\"]\s*,\s*([^)]*)\)/g,
    (m, p1, p2) =>
      `router.push({ pathname: '/${p1}', params: ${p2.trim() || "{}"} })`,
  );

  // onPress={() => navigation.navigate("profile")} -> router
  src = src.replace(
    /onPress=\{\s*\(\)\s*=>\s*navigation\.navigate\(\s*['\"]([A-Za-z0-9_\-\/]+)['\"]\s*\)\s*\}/g,
    (m, p1) => `onPress={() => router.push({ pathname: '/${p1}' })}`,
  );

  if (src !== original) {
    fs.writeFileSync(file, src, "utf8");
    console.log("Patched", path.relative(root, file));
  }
}

for (const dir of scanDirs) {
  if (!fs.existsSync(dir)) continue;
  walk(dir, processFile);
}

console.log("Migration script finished.");
