import {assert} from './assert.js';
import {Driver} from '../driver.js';
import '../extension.js';

describe('Driver', function() {
	describe('required element lookups', function() {
		let container;
		let driver;
		let host;
		let shadow;

		beforeEach(function() {
			container = document.createElement('div');
			host = document.createElement('div');
			host.className = 'host';
			container.appendChild(host);
			document.body.appendChild(container);
			shadow = host.attachShadow({mode: 'open'});
			driver = new Driver(window, container);
		});

		afterEach(function() {
			container.remove();
		});

		it('returns a matching shadow descendant', async function() {
			const element = document.createElement('input');
			shadow.appendChild(element);
			assert.strictEqual(await driver.getShadow('.host', 'input'), element);
		});

		it('rejects a missing shadow descendant', async function() {
			await assert.throwAsync(() => driver.getShadow('.host', '.missing'), error => error.message === 'No element match shadow selector .missing for selector .host');
		});

		it('rejects a host without an open shadow root', async function() {
			await assert.throwAsync(() => driver.getShadow(container, 'input'), error => error.message.startsWith('No open shadow root for selector '));
		});

		it('rejects a closed shadow root', async function() {
			const closed_host = document.createElement('div');
			closed_host.attachShadow({mode: 'closed'});
			container.appendChild(closed_host);
			await assert.throwAsync(() => driver.getShadow(closed_host, 'input'), error => error.message.startsWith('No open shadow root for selector '));
		});

		it('preserves host lookup and invalid selector errors', async function() {
			await assert.throwAsync(() => driver.getShadow('.missing', 'input'), error => error.message === 'No element match selector .missing');
			await assert.throwAsync(() => driver.getShadow('.host', '['), error => error.name === 'SyntaxError');
		});

		it('honors hidden host lookup options', async function() {
			host.style.display = 'none';
			const element = document.createElement('span');
			shadow.appendChild(element);
			await assert.throwAsync(() => driver.getShadow('.host', 'span'), error => error.message === 'Element is not visible .host');
			assert.strictEqual(await driver.getShadow('.host', 'span', {hidden: true}), element);
		});

		it('propagates missing shadow matches without invoking an evaluator', async function() {
			let called = false;
			await assert.throwAsync(() => driver.evalShadow('.host', '.missing', () => {
				called = true;
			}), error => error.message === 'No element match shadow selector .missing for selector .host');
			assert.strictEqual(called, false);
			await assert.throwAsync(() => driver.getValueShadow('.host', '.missing'), error => error.message === 'No element match shadow selector .missing for selector .host');
		});

		it('returns the deepest first text match', async function() {
			const wrapper = document.createElement('div');
			const first = document.createElement('span');
			first.textContent = 'target';
			wrapper.appendChild(first);
			host.appendChild(wrapper);
			host.appendChild(first.cloneNode(true));
			assert.strictEqual(await driver.getByText('.host', 'target'), first);
		});

		it('returns the root itself when its text matches', async function() {
			host.textContent = 'target';
			assert.strictEqual(await driver.getByText('.host', 'target'), host);
		});

		it('accepts empty text as an exact match', async function() {
			assert.strictEqual(await driver.getByText('.host', ''), host);
		});

		it('rejects missing and partial text matches', async function() {
			host.textContent = 'target';
			await assert.throwAsync(() => driver.getByText('.host', 'tar'), error => error.message === 'No element match text tar for selector .host');
		});

		it('preserves root lookup errors for text searches', async function() {
			await assert.throwAsync(() => driver.getByText('.missing', 'target'), error => error.message === 'No element match selector .missing');
		});
	});

	describe('#waitFor', function() {
		let container;
		let driver;
		let timer;

		beforeEach(function() {
			container = document.createElement('div');
			document.body.appendChild(container);
			driver = new Driver(window, container);
		});

		afterEach(function() {
			window.clearTimeout(timer);
			container.remove();
		});

		it('returns an existing element immediately, even when hidden', async function() {
			const element = document.createElement('span');
			element.hidden = true;
			container.appendChild(element);
			assert.strictEqual(await driver.waitFor('span', 0), element, 'Existing element is returned');
		});

		it('waits for an asynchronously inserted element', async function() {
			const element = document.createElement('time');
			const pending = driver.waitFor('time');
			timer = window.setTimeout(() => container.appendChild(element), 50);
			assert.strictEqual(await pending, element, 'Delayed element is returned');
		});

		it('waits for an element to match the requested state', async function() {
			const element = document.createElement('button');
			element.disabled = true;
			container.appendChild(element);
			const pending = driver.waitFor('button:not(:disabled)');
			timer = window.setTimeout(() => {
				element.disabled = false;
			}, 50);
			assert.strictEqual(await pending, element, 'Updated element is returned');
		});

		it('rejects when the selector does not match before the timeout', async function() {
			let error;
			try {
				await driver.waitFor('.missing', 50);
			}
			catch(reason) {
				error = reason;
			}
			assert.strictEqual(error?.message, 'Timed out waiting for selector .missing', 'Timeout identifies the missing selector');
		});

		it('only searches within the configured root', async function() {
			const scoped_driver = new Driver(window, document.createElement('div'));
			container.appendChild(document.createElement('span'));
			let error;
			try {
				await scoped_driver.waitFor('span', 0);
			}
			catch(reason) {
				error = reason;
			}
			assert.strictEqual(error?.message, 'Timed out waiting for selector span', 'Elements outside the root are ignored');
		});

		it('rejects invalid selectors', async function() {
			let error;
			try {
				await driver.waitFor('[');
			}
			catch(reason) {
				error = reason;
			}
			assert.strictEqual(error?.name, 'SyntaxError', 'Invalid selector errors are preserved');
		});
	});
});
