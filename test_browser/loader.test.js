import {assert} from './assert.js';
import {Loader} from '../loader.js';

describe('Loader', function() {
	let loader;
	let urls;
	let original_nodes;
	let container;

	beforeEach(function() {
		loader = new Loader(document, {nocache: false});
		urls = [];
		original_nodes = new Set(document.head.children);
		container = document.createElement('div');
		document.body.appendChild(container);
	});

	afterEach(function() {
		for(const node of Array.from(document.head.children)) {
			if(!original_nodes.has(node)) {
				node.remove();
			}
		}
		for(const url of urls) {
			URL.revokeObjectURL(url);
		}
		container.remove();
	});

	/**
	 * Create a resource URL that is revoked after the test
	 * @param {string} content - Resource contents
	 * @param {string} type - Resource MIME type
	 * @returns {string} The object URL
	 */
	function resource(content, type) {
		const url = URL.createObjectURL(new Blob([content], {type}));
		urls.push(url);
		return url;
	}

	it('returns the added script from loadJavascript', async function() {
		const url = resource('', 'text/javascript');
		const node = await loader.loadJavascript(url, 'text/javascript');
		assert.strictEqual(node.tagName, 'SCRIPT');
		assert.strictEqual(node.src, url);
		assert.strictEqual(node.parentNode, document.head);
	});

	it('returns the existing library script without adding another', async function() {
		const url = resource('', 'text/javascript');
		const node = await loader.loadLibrary(url);
		const count = document.head.children.length;
		assert.strictEqual(await loader.loadLibrary(url), node);
		assert.strictEqual(document.head.children.length, count);
	});

	it('returns the added module script', async function() {
		const node = await loader.loadModule(resource('export {};', 'text/javascript'));
		assert.strictEqual(node.type, 'module');
		assert.strictEqual(node.parentNode, document.head);
	});

	it('returns added and existing stylesheet nodes', async function() {
		const url = resource('', 'text/css');
		const node = await loader.loadCSS(url);
		assert.strictEqual(node.tagName, 'LINK');
		assert.strictEqual(node.href, url);
		assert.strictEqual(node.parentNode, document.head);
		const count = document.head.children.length;
		assert.strictEqual(await loader.loadCSS(url), node);
		assert.strictEqual(document.head.children.length, count);
	});

	it('returns sequentially loaded scripts in input order', async function() {
		const first = resource('document.body.dataset.loaderSequence = "first";', 'text/javascript');
		const second = resource('document.body.dataset.loaderSequence += ",second";', 'text/javascript');
		try {
			const nodes = await loader.loadQueuedLibraries([first, second]);
			assert.strictEqual(nodes.length, 2);
			assert.strictEqual(nodes[0].src, first);
			assert.strictEqual(nodes[1].src, second);
			assert.strictEqual(document.body.dataset['loaderSequence'], 'first,second');
		}
		finally {
			delete document.body.dataset['loaderSequence'];
		}
	});

	it('returns concurrently loaded scripts in input order', async function() {
		const first = resource('', 'text/javascript');
		const second = resource('', 'text/javascript');
		const nodes = await loader.loadConcurrentLibraries([first, second]);
		assert.strictEqual(nodes.length, 2);
		assert.strictEqual(nodes[0].src, first);
		assert.strictEqual(nodes[1].src, second);
	});

	it('returns empty arrays for empty library batches', async function() {
		assert.strictEqual((await loader.loadQueuedLibraries([])).length, 0);
		assert.strictEqual((await loader.loadConcurrentLibraries([])).length, 0);
	});

	it('returns the imported first body element from loadHTML', async function() {
		const url = resource('<html><body><section>Content</section><aside>Ignored</aside></body></html>', 'text/html');
		const node = await loader.loadHTML(url, container);
		assert.strictEqual(node, container.firstElementChild);
		assert.strictEqual(node.tagName, 'SECTION');
		assert.strictEqual(node.ownerDocument, document);
		assert.strictEqual(container.children.length, 1);
	});

	it('returns the imported first head element from loadHTMLTemplate', async function() {
		const url = resource('<html><head><template><span>Content</span></template></head><body></body></html>', 'text/html');
		const node = await loader.loadHTMLTemplate(url, container);
		assert.strictEqual(node, container.firstElementChild);
		assert.strictEqual(node.tagName, 'TEMPLATE');
		assert.strictEqual(node.ownerDocument, document);
	});
});
