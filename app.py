import streamlit as st
import streamlit.components.v1 as components
st.set_page_config(page_title="CSSD System", layout="wide")
st.markdown(
    "<style>header,footer{visibility:hidden;}"
    ".block-container{padding:0;}</style>",
    unsafe_allow_html=True,
)
components.iframe("app/static/index.html", height=900, scrolling=True)
