/*
 * Copyright 2025 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import { createOptimizedPicture, decorateIcons, readBlockConfig } from '../../scripts/aem.js';
import { fetchPlaceholders } from '../../scripts/placeholders.js';

/**
 * Returns true only for http/https (or relative) URLs.
 * @param {string} url
 * @returns {boolean}
 */
function isSafeUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const t = url.trim();
  if (t === '') return false;
  try {
    const u = new URL(t, window.location.origin);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Returns true for absolute http/https URLs that leave this site.
 * @param {string} url
 * @returns {boolean}
 */
function isExternalUrl(url) {
  if (!isSafeUrl(url)) return false;
  try {
    const u = new URL(url, window.location.origin);
    if (u.hostname === 'communities') return false;
    return u.origin !== window.location.origin;
  } catch {
    return false;
  }
}

/**
 * Converts same-origin absolute URLs to relative path and preserves relative links.
 * @param {string} url
 * @returns {string|null}
 */
function normalizeLink(url) {
  if (!isSafeUrl(url)) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const u = new URL(trimmed, window.location.origin);
    if (u.origin === window.location.origin) return `${u.pathname}${u.search}${u.hash}`;
    if (u.hostname === 'communities') {
      const path = u.pathname.startsWith('/communities') ? u.pathname : `/communities${u.pathname}`;
      return `${path}${u.search}${u.hash}`;
    }
    return u.toString();
  } catch {
    return null;
  }
}

/**
 * Checks if a row is a config row.
 * @param {HTMLDivElement} row
 * @returns {boolean}
 */
function isConfigRow(row) {
  const cols = [...row.children];
  if (cols.length !== 2) return false;
  const key = (cols[0]?.textContent || '').trim().toLowerCase().replace(/\s+/g, '');
  return key === 'addcommunitylink' || key === 'addcommunity';
}

/**
 * Extracts add community link from config row.
 * @param {HTMLDivElement} row
 * @returns {string|null}
 */
function getAddCommunityLinkFromRow(row) {
  const cols = [...row.children];
  const linkEl = cols[1]?.querySelector('a[href]');
  const href = linkEl?.getAttribute('href');
  if (href && isSafeUrl(href)) return normalizeLink(href);
  const text = (cols[1]?.textContent || '').trim();
  if (text && isSafeUrl(text)) return normalizeLink(text);
  return null;
}

/**
 * Parses column 2 into leads, description, slack link, and a generic (e.g. wiki) link.
 * @param {HTMLElement} col
 * @returns {{
 *   leads: string[], description: string,
 *   slackUrl: string|null, slackText: string|null,
 *   wikiUrl: string|null, wikiText: string|null
 * }}
 */
function parseDetailsColumn(col) {
  const result = {
    leads: [], description: '', slackUrl: null, slackText: null, wikiUrl: null, wikiText: null,
  };
  if (!col) return result;

  const listItems = col.querySelectorAll('ul li, ol li');
  const leadItems = [...listItems].filter((li) => !li.querySelector('a[href]'));
  if (leadItems.length > 0) {
    result.leads = leadItems.map((li) => (li.textContent || '').trim()).filter(Boolean);
  } else {
    const clone = col.cloneNode(true);
    clone.querySelectorAll('a, p').forEach((el) => el.remove());
    const parts = (clone.textContent || '').split(/\n|•|[-–—]/).map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) result.leads = parts;
  }

  const descParts = [...col.querySelectorAll('p')]
    .map((p) => {
      const clone = p.cloneNode(true);
      clone.querySelectorAll('a').forEach((a) => a.remove());
      return (clone.textContent || '').trim();
    })
    .filter(Boolean);
  result.description = descParts.join(' ');

  col.querySelectorAll('a[href]').forEach((link) => {
    const href = normalizeLink(link.getAttribute('href'));
    if (!href) return;
    const { hostname } = new URL(href, window.location.origin);
    const type = hostname === 'slack.com' || hostname.endsWith('.slack.com') ? 'slack' : 'wiki';
    if (result[`${type}Url`]) return;
    result[`${type}Url`] = href;
    result[`${type}Text`] = link.textContent.trim() || null;
  });

  return result;
}

/**
 * Formats Slack link text as hashtag (e.g. #tech-community-mcp).
 * @param {string|null} text
 * @returns {string}
 */
function formatSlackChannelText(text) {
  if (!text || !text.trim()) return 'Slack';
  const t = text.trim();
  if (t.startsWith('http://') || t.startsWith('https://')) return 'Slack';
  return t.startsWith('#') ? t : `#${t}`;
}

/**
 * Decorates the Communities Card List block.
 * Same authoring as communities block: 2 columns, Photo+Name | Leads list + Slack + Events links.
 * Renders a compact directory with a separate contribution action.
 * @param {HTMLElement} block
 */
export default async function decorate(block) {
  try {
    const placeholders = await fetchPlaceholders();
    const rows = [...block.children];

    let addCommunityLink = null;
    let contentStartIndex = 0;

    if (rows.length > 0 && isConfigRow(rows[0])) {
      addCommunityLink = getAddCommunityLinkFromRow(rows[0]);
      contentStartIndex = 1;
    }
    if (!addCommunityLink) {
      const config = readBlockConfig(block);
      if (config.addCommunityLink && isSafeUrl(config.addCommunityLink)) {
        addCommunityLink = normalizeLink(config.addCommunityLink);
      }
    }

    const grid = document.createElement('ul');
    grid.className = 'communities-card-list-grid';
    grid.setAttribute('role', 'list');
    const fragment = document.createDocumentFragment();

    for (let i = contentStartIndex; i < rows.length; i += 1) {
      const row = rows[i];
      const cols = [...row.children];
      // eslint-disable-next-line no-continue -- pre-existing, TECHCOM-104
      if (cols.length < 2) continue;

      const col1 = cols[0];
      const col2 = cols[1];

      const card = document.createElement('li');
      card.className = 'communities-card-list-card';
      const header = document.createElement('div');
      header.className = 'communities-card-list-header';

      const photoDiv = document.createElement('div');
      photoDiv.className = 'communities-card-list-photo';
      const img = col1?.querySelector('img') || col1?.querySelector('picture img');
      if (img) {
        const picture = createOptimizedPicture(img.src, img.alt || '', false, [{ width: '160' }]);
        const optimized = picture.querySelector('img');
        optimized.width = 64;
        optimized.height = 64;
        photoDiv.appendChild(picture);
      } else {
        const placeholder = document.createElement('div');
        placeholder.className = 'communities-card-list-photo-placeholder';
        placeholder.setAttribute('aria-hidden', 'true');
        photoDiv.appendChild(placeholder);
      }
      header.appendChild(photoDiv);

      const body = document.createElement('div');
      body.className = 'communities-card-list-body';

      let nameText = '';
      if (col1) {
        const clone = col1.cloneNode(true);
        clone.querySelectorAll('picture, img').forEach((el) => el.remove());
        nameText = (clone.textContent || '').trim();
      }

      const {
        leads, description, slackUrl, slackText, wikiUrl, wikiText,
      } = parseDetailsColumn(col2);

      const nameEl = document.createElement('h3');
      nameEl.className = 'communities-card-list-name';
      const nameUrl = normalizeLink(col1.querySelector('a[href]')?.getAttribute('href'));
      if (nameUrl) {
        const link = document.createElement('a');
        link.href = nameUrl;
        link.textContent = nameText || 'Community';
        if (isExternalUrl(nameUrl)) {
          link.target = '_blank';
          link.rel = 'noopener';
        }
        nameEl.append(link);
      } else nameEl.textContent = nameText || 'Community';
      header.append(nameEl);
      card.append(header);

      if (leads.length > 0) {
        const label = document.createElement('p');
        label.className = 'communities-card-list-leads-label';
        label.textContent = 'Community leads';
        const leadsList = document.createElement('ul');
        leadsList.className = 'communities-card-list-leads';
        leadsList.setAttribute('aria-label', 'Community leads');
        leads.forEach((lead) => {
          const li = document.createElement('li');
          li.textContent = lead;
          leadsList.appendChild(li);
        });
        const group = document.createElement('div');
        group.append(label, leadsList);
        body.append(group);
      }

      if (description) {
        const descEl = document.createElement('p');
        descEl.className = 'communities-card-list-description';
        descEl.textContent = description;
        const disclosure = document.createElement('details');
        disclosure.className = 'communities-card-list-about';
        const summary = document.createElement('summary');
        summary.textContent = 'About this community';
        disclosure.append(summary, descEl);
        body.append(disclosure);
      }

      if (slackUrl || wikiUrl) {
        const links = document.createElement('div');
        links.className = 'communities-card-list-links';

        if (wikiUrl) {
          const a = document.createElement('a');
          a.href = wikiUrl;
          a.className = 'communities-card-list-link';
          if (isExternalUrl(wikiUrl)) {
            a.setAttribute('target', '_blank');
            a.setAttribute('rel', 'noopener');
          }
          const icon = document.createElement('span');
          icon.className = 'icon icon-community-link';
          icon.setAttribute('aria-hidden', 'true');
          a.appendChild(icon);
          a.appendChild(document.createTextNode(wikiText || 'Wiki'));
          links.appendChild(a);
        }

        if (slackUrl) {
          const a = document.createElement('a');
          a.href = slackUrl;
          a.className = 'communities-card-list-link';
          if (isExternalUrl(slackUrl)) {
            a.setAttribute('target', '_blank');
            a.setAttribute('rel', 'noopener');
          }
          const icon = document.createElement('span');
          icon.className = 'icon icon-slack';
          icon.setAttribute('aria-hidden', 'true');
          a.appendChild(icon);
          a.appendChild(document.createTextNode(formatSlackChannelText(slackText) || 'Slack'));
          links.appendChild(a);
        }

        body.appendChild(links);
      }

      card.appendChild(body);
      fragment.appendChild(card);
    }

    const addCard = document.createElement('article');
    addCard.className = 'communities-card-list-add';
    const addBody = document.createElement('div');
    addBody.className = 'communities-card-list-add-body';
    const addText = document.createElement('p');
    addText.className = 'communities-card-list-add-text';
    addText.textContent = placeholders.doYouWantToStartCommunity || 'Do you want to start a community?';
    const addBtn = document.createElement('a');
    addBtn.href = addCommunityLink || '/communities/new-community';
    if (isExternalUrl(addBtn.href)) {
      addBtn.target = '_blank';
      addBtn.rel = 'noopener';
    }
    addBtn.className = 'communities-card-list-add-btn button primary';
    addBtn.textContent = placeholders.submitProposal || 'Submit Proposal';
    addBody.appendChild(addText);
    addBody.appendChild(addBtn);
    addCard.appendChild(addBody);

    grid.appendChild(fragment);
    decorateIcons(grid);
    block.textContent = '';

    const wrapper = document.createElement('div');
    wrapper.className = 'communities-card-list-wrapper';
    wrapper.append(grid, addCard);
    block.appendChild(wrapper);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Failed to decorate communities-card-list block:', error);
    block.innerHTML = '<p class="communities-card-list-error">Unable to load communities.</p>';
  }
}
