import sys
import os

# Point Flask to the project root for templates and static files
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, root)

from flask import Flask

app = Flask(
    __name__,
    template_folder=os.path.join(root, 'templates'),
    static_folder=os.path.join(root, 'static')
)

# Import all routes from app.py
from app import *