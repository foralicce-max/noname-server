export function patchLoader(rawJs) {
	return rawJs
		.replaceAll("`${path}?v=${version}&t=${Date.now()}`", "`${path}?v=${version}`")
		.replace(
			/return new Promise\(\(resolve, reject\) => \{[\s\S]*?document\.head\.appendChild\(script\);\s*\}\);/,
			`return new Promise((resolve, reject) => {
		const loadAttempt = attempt => {
			const el = document.createElement("script");
			el.src = attempt === 0 ? \`\${path}?v=\${version}\` : \`\${path}?v=\${version}&retry=\${attempt}\`;
			el.onload = () => {
				el.remove();
				resolve(el);
			};
			el.onerror = () => {
				el.remove();
				if (attempt < 2) {
					setTimeout(() => loadAttempt(attempt + 1), 300 * (attempt + 1));
				} else {
					reject(new Error(\`Failed to load script: \${path}\`));
				}
			};
			document.head.appendChild(el);
		};
		loadAttempt(0);
	});`,
		);
}

export function patchGet(rawJs) {
	return rawJs.replace(
		'import { Promises } from "./promises.js";',
		"class Promises { zip() { return new Promise((resolve) => get.zip(resolve)); } }",
	);
}
