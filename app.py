import os
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
from flask import Flask, jsonify, render_template, request
from datetime import datetime

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache
cache = {
    "data": None,
    "last_fetched": None
}

def parse_release_notes(xml_content):
    root = ET.fromstring(xml_content)
    namespaces = {'atom': 'http://www.w3.org/2005/Atom'}
    entries_data = []
    
    entries = root.findall('atom:entry', namespaces)
    for entry in entries:
        title_node = entry.find('atom:title', namespaces)
        updated_node = entry.find('atom:updated', namespaces)
        content_node = entry.find('atom:content', namespaces)
        link_node = entry.find('atom:link[@rel="alternate"]', namespaces)
        if link_node is None:
            link_node = entry.find('atom:link', namespaces)
            
        date_str = title_node.text if title_node is not None else ""
        updated_str = updated_node.text if updated_node is not None else ""
        content_html = content_node.text if content_node is not None else ""
        link_url = link_node.attrib.get('href') if link_node is not None else ""
        
        # Parse content HTML into sub-updates grouped by type
        soup = BeautifulSoup(content_html, 'html.parser')
        updates = []
        
        current_type = "General"
        current_paragraphs = []
        
        # HTML can contain <h3> headings followed by paragraphs or lists
        for child in soup.contents:
            if child.name in ['h3', 'h4', 'h2']:
                if current_paragraphs:
                    html_content = "".join(str(c) for c in current_paragraphs)
                    # Clean snippet text
                    temp_soup = BeautifulSoup(html_content, 'html.parser')
                    text_snippet = temp_soup.get_text().strip()
                    text_snippet = " ".join(text_snippet.split())
                    updates.append({
                        "type": current_type,
                        "content": html_content,
                        "snippet": text_snippet
                    })
                current_type = child.get_text().strip()
                current_paragraphs = []
            elif child.name:
                current_paragraphs.append(child)
                
        if current_paragraphs:
            html_content = "".join(str(c) for c in current_paragraphs)
            temp_soup = BeautifulSoup(html_content, 'html.parser')
            text_snippet = temp_soup.get_text().strip()
            text_snippet = " ".join(text_snippet.split())
            updates.append({
                "type": current_type,
                "content": html_content,
                "snippet": text_snippet
            })
            
        # Fallback if no specific sub-updates are parsed
        if not updates and content_html.strip():
            temp_soup = BeautifulSoup(content_html, 'html.parser')
            text_snippet = temp_soup.get_text().strip()
            text_snippet = " ".join(text_snippet.split())
            updates.append({
                "type": "General",
                "content": content_html,
                "snippet": text_snippet
            })
            
        entries_data.append({
            "date": date_str,
            "updated": updated_str,
            "link": link_url,
            "updates": updates
        })
        
    return entries_data

def get_feed_data(force_refresh=False):
    now = datetime.now()
    if not force_refresh and cache["data"] and cache["last_fetched"]:
        age = (now - cache["last_fetched"]).total_seconds()
        if age < 300: # 5 minutes cache
            return cache["data"], False, cache["last_fetched"]
            
    # Fetch fresh data
    response = requests.get(FEED_URL, timeout=15)
    response.raise_for_status()
    
    parsed_data = parse_release_notes(response.content)
    cache["data"] = parsed_data
    cache["last_fetched"] = now
    return parsed_data, True, now

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    try:
        data, is_fresh, fetch_time = get_feed_data(force_refresh)
        return jsonify({
            "success": True,
            "data": data,
            "is_fresh": is_fresh,
            "last_fetched": fetch_time.isoformat()
        })
    except Exception as e:
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500

if __name__ == '__main__':
    app.run(debug=True, host='127.0.0.1', port=5000)
