// 3c-content-library/supabase-client.js
/**
 * Enhanced Supabase Client for 3C Public Library
 * Handles all database operations with proper relational structure
 */

class SupabaseClient {
    constructor() {
        this.client = null;
        this.isConnected = false;
    }

    /**
     * Initialize Supabase client
     */
    async init(url, anonKey) {
        try {
            // Check if Supabase library is loaded
            if (typeof supabase === 'undefined') {
                throw new Error('Supabase library not loaded. Please check your internet connection.');
            }
            
            this.client = supabase.createClient(url, anonKey);
            this.isConnected = true;
            console.log('✅ Supabase client initialized');
            return true;
        } catch (error) {
            console.error('❌ Supabase initialization failed:', error);
            this.isConnected = false;
            throw error;
        }
    }

    /**
     * Test connection
     */
    async testConnection() {
        if (!this.client) {
            throw new Error('Supabase client not initialized');
        }
        
        try {
            const { data, error } = await this.client
                .from('folders')
                .select('count')
                .limit(1);
            
            if (error) throw error;
            return true;
        } catch (error) {
            console.error('Connection test failed:', error);
            throw error;
        }
    }

    // ==================== FOLDER OPERATIONS ====================

    /**
     * Get all folders with stats
     */
    async getFolders() {
        const { data, error } = await this.client
            .from('folders_with_stats')
            .select('*')
            .order('created_at', { ascending: false });
        
        if (error) throw error;
        const foldersList = data || [];

        if (foldersList.length > 0) {
            // Merge display_style directly from folders table — bypasses
            // any gap in the folders_with_stats view not knowing about
            // the newer column yet.
            try {
                const { data: styles, error: styleError } = await this.client
                    .from('folders')
                    .select('id, display_style');
                if (!styleError && styles) {
                    const styleMap = {};
                    styles.forEach(s => { styleMap[s.id] = s.display_style; });
                    foldersList.forEach(f => { f.display_style = styleMap[f.id] || f.display_style || 'default'; });
                }
            } catch (e) {
                console.warn('Could not merge display_style from folders:', e);
            }

            // Item counts for Collection folders — the stats view only
            // counts content_public/content_private, so it always shows
            // 0 here. Compute the real count from content_public_series.
            const collectionFolderIds = foldersList.filter(f => f.display_style === 'collection').map(f => f.id);
            if (collectionFolderIds.length > 0) {
                try {
                    const { data: seriesRows, error: seriesError } = await this.client
                        .from('content_public_series')
                        .select('folder_id')
                        .in('folder_id', collectionFolderIds);
                    if (!seriesError && seriesRows) {
                        const countMap = {};
                        seriesRows.forEach(r => { countMap[r.folder_id] = (countMap[r.folder_id] || 0) + 1; });
                        foldersList.forEach(f => {
                            if (f.display_style === 'collection') {
                                f.actual_item_count = countMap[f.id] || 0;
                            }
                        });
                    }
                } catch (e) {
                    console.warn('Could not compute content_public_series item counts:', e);
                }
            }
        }

        return foldersList;
    }

    /**
     * Get single folder by ID or slug
     */
    async getFolder(idOrSlug) {
        const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
        
        const { data, error } = await this.client
            .from('folders')
            .select('*')
            .eq(isUUID ? 'id' : 'slug', idOrSlug)
            .single();
        
        if (error) throw error;
        return data;
    }

    /**
     * Create new folder
     */
    async createFolder(title, description = '', tableName = '', isPublic = true, parentId = null, folderType = 'root', customUrl = null, displayStyle = 'default') {
        try {
            console.log('📁 Creating folder with params:', { title, tableName, isPublic, parentId, folderType, customUrl, displayStyle });
            
            // Generate slug from title (or use custom URL)
            const { data: slugData, error: slugError } = await this.client
                .rpc('generate_folder_slug', { 
                    title_text: title,
                    parent_folder_id: parentId,
                    custom_slug: customUrl
                });
            
            if (slugError) {
                console.error('❌ Slug generation error:', slugError);
                throw new Error(`Slug generation failed: ${slugError.message || JSON.stringify(slugError)}`);
            }
            
            console.log('✅ Generated slug:', slugData);
            
            const folderData = {
                title: title,
                slug: slugData,
                custom_url: customUrl,
                table_name: tableName,
                description: description,
                is_public: isPublic,
                parent_id: parentId,
                folder_type: folderType,
                display_style: displayStyle
            };
            
            console.log('📤 Inserting folder data:', folderData);
            
            const { data, error } = await this.client
                .from('folders')
                .insert([folderData])
                .select()
                .single();
            
            if (error) {
                console.error('❌ Insert error:', error);
                throw new Error(`Folder insert failed: ${error.message || JSON.stringify(error)}`);
            }
            
            console.log('✅ Folder created successfully:', data);
            return data;
        } catch (error) {
            console.error('❌ createFolder error:', error);
            throw error;
        }
    }

    /**
     * Update folder
     */
    async updateFolder(id, updates) {
        // If title is updated, regenerate slug
        if (updates.title) {
            const { data: slugData, error: slugError } = await this.client
                .rpc('generate_slug', { title_text: updates.title });
            
            if (!slugError) {
                updates.slug = slugData;
            }
        }

        const { data, error } = await this.client
            .from('folders')
            .update(updates)
            .eq('id', id)
            .select()
            .single();
        
        if (error) throw error;
        return data;
    }

    /**
     * Delete folder
     */
    async deleteFolder(id) {
        const { error } = await this.client
            .from('folders')
            .delete()
            .eq('id', id);
        
        if (error) throw error;
        return true;
    }

    // ==================== CONTENT OPERATIONS ====================

    /**
     * Get content table name based on folder
     */
    async getContentTable(folderId) {
        const folder = await this.getFolder(folderId);
        return folder.is_public ? 'content_public' : 'content_private';
    }

    /**
     * Get all content for a folder
     */
    async getContentByFolder(folderId) {
        // A private folder opened with its password keeps its content in this tab
        const opened = sessionStorage.getItem('folderItems:' + folderId);
        if (opened) return JSON.parse(opened);

        const tableName = await this.getContentTable(folderId);
        
        const { data, error } = await this.client
            .from(tableName)
            .select('id, folder_id, title, type, url, external_url, thumbnail_url, description, file_size, custom_url, slug, table_name, display_order, view_count, last_viewed_at, created_at, updated_at')
            .eq('folder_id', folderId)
            .order('display_order', { ascending: true });
        
        if (error) throw error;
        return data || [];
    }

    /**
     * Get single content by ID (tries both tables)
     */
    async getContent(id) {
        // Try public first
        let { data, error } = await this.client
            .from('content_public')
            .select('id, folder_id, title, type, url, external_url, thumbnail_url, description, file_size, custom_url, slug, table_name, display_order, view_count, last_viewed_at, created_at, updated_at, folders(*)')
            .eq('id', id)
            .single();
        
        if (!error && data) return data;
        
        // Try private
        ({ data, error } = await this.client
            .from('content_private')
            .select('id, folder_id, title, type, url, external_url, thumbnail_url, description, file_size, custom_url, slug, table_name, display_order, view_count, last_viewed_at, created_at, updated_at, folders(*)')
            .eq('id', id)
            .single());
        
        if (error) throw error;
        return data;
    }

    /**
     * Create new content
     */
    async createContent(contentData) {
        const tableName = await this.getContentTable(contentData.folder_id);
        const folder = await this.getFolder(contentData.folder_id);
        
        // Generate unique slug for content (or use custom URL)
        console.log('🔧 Calling generate_content_slug_v2 with:', {
            content_title: contentData.title,
            folder_uuid: contentData.folder_id,
            custom_slug: contentData.custom_url || null
        });
        
        const { data: slugData, error: slugError } = await this.client
            .rpc('generate_content_slug_v2', { 
                content_title: contentData.title,
                folder_uuid: contentData.folder_id,
                custom_slug: contentData.custom_url || null
            });
        
        if (slugError) {
            console.error('❌ generate_content_slug_v2 error:', slugError);
            throw new Error(`Slug generation failed: ${slugError.message || JSON.stringify(slugError)}`);
        }
        
        console.log('✅ Generated slug:', slugData);
        
        // Get max display_order for this folder
        const { data: maxOrder } = await this.client
            .from(tableName)
            .select('display_order')
            .eq('folder_id', contentData.folder_id)
            .order('display_order', { ascending: false })
            .limit(1)
            .single();
        
        const displayOrder = maxOrder ? maxOrder.display_order + 1 : 0;

        const { data, error } = await this.client
            .from(tableName)
            .insert([{
                ...contentData,
                slug: slugData,
                custom_url: contentData.custom_url || null,
                table_name: folder.table_name,
                display_order: displayOrder
            }])
            .select()
            .single();
        
        if (error) throw error;
        return data;
    }

    /**
     * Update content
     */
    async updateContent(id, updates, folderId) {
        const tableName = await this.getContentTable(folderId || updates.folder_id);
        
        const { data, error } = await this.client
            .from(tableName)
            .update(updates)
            .eq('id', id)
            .select()
            .single();
        
        if (error) throw error;
        return data;
    }

    /**
     * Delete content (tries both tables)
     */
    async deleteContent(id, folderId) {
        const tableName = await this.getContentTable(folderId);
        
        const { error } = await this.client
            .from(tableName)
            .delete()
            .eq('id', id);
        
        if (error) throw error;
        return true;
    }

    /**
     * Reorder content within folder
     */
    async reorderContent(contentId, newOrderIndex, folderId) {
        const tableName = await this.getContentTable(folderId);
        
        const { data, error } = await this.client
            .from(tableName)
            .update({ display_order: newOrderIndex })
            .eq('id', contentId)
            .select()
            .single();
        
        if (error) throw error;
        return data;
    }

    /**
     * Move content up in order
     */
    async moveContentUp(contentId) {
        return this.swapWithNeighbour(contentId, -1);
    }

    /**
     * Move content down in order
     */
    async moveContentDown(contentId) {
        return this.swapWithNeighbour(contentId, 1);
    }

    /**
     * Swap order numbers with the item above (-1) or below (1),
     * even when there is a gap between the numbers
     */
    async swapWithNeighbour(contentId, step) {
        const content = await this.getContent(contentId);
        const items = await this.getContentByFolder(content.folder_id);
        const index = items.findIndex(i => i.id === contentId);
        const other = items[index + step];
        if (index < 0 || !other) return content;

        await this.updateContent(contentId, { display_order: other.display_order }, content.folder_id);
        await this.updateContent(other.id, { display_order: items[index].display_order }, content.folder_id);

        return await this.getContent(contentId);
    }

    // ==================== SERIES CONTENT OPERATIONS ====================
    // For Collection-style folders — content_public_series, a separate
    // table from content_public/content_private so nothing about the
    // existing tables (or their triggers/RPCs) is touched.

    /**
     * Get all series content for a Collection-style folder
     */
    async getContentPublicSeries(folderId) {
        const { data, error } = await this.client
            .from('content_public_series')
            .select('*')
            .eq('folder_id', folderId)
            .order('display_order', { ascending: true });
        
        if (error) throw error;
        return data || [];
    }

    /**
     * Create new series content item
     */
    async createSeriesContent(contentData) {
        // Simple client-side slug — content_public_series has no slug
        // RPC of its own (unlike content_public), so this keeps it
        // self-contained rather than depending on a function built for
        // a different table.
        const slugBase = (contentData.custom_url || contentData.title || 'item')
            .toString().toLowerCase().trim()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '');
        const slug = contentData.custom_url || (slugBase + '-' + Date.now().toString(36).slice(-5));

        const { data: maxOrder } = await this.client
            .from('content_public_series')
            .select('display_order')
            .eq('folder_id', contentData.folder_id)
            .order('display_order', { ascending: false })
            .limit(1)
            .single();
        const displayOrder = maxOrder ? maxOrder.display_order + 1 : 0;

        const { data, error } = await this.client
            .from('content_public_series')
            .insert([{
                ...contentData,
                slug: slug,
                display_order: displayOrder
            }])
            .select()
            .single();
        
        if (error) throw error;
        return data;
    }

    /**
     * Update series content item
     */
    async updateSeriesContent(id, updates) {
        const { data, error } = await this.client
            .from('content_public_series')
            .update(updates)
            .eq('id', id)
            .select()
            .single();
        
        if (error) throw error;
        return data;
    }

    /**
     * Delete series content item
     */
    async deleteSeriesContent(id) {
        const { error } = await this.client
            .from('content_public_series')
            .delete()
            .eq('id', id);
        
        if (error) throw error;
        return true;
    }

    // ==================== ANALYTICS OPERATIONS ====================

    /**
     * Count one view of an item, once per tab. The owner's own visits are not counted.
     */
    async incrementViewCount(contentId) {
        const key = 'viewed:' + contentId;
        if (!contentId || sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, '1');
        const { error } = await this.client
            .rpc('increment_view_count', { content_uuid: contentId });
        
        if (error) console.error('Failed to increment view count:', error);
    }

    /**
     * For ?content=ID links on the viewers: returns the item's manifest, or
     * sends the visitor to the file itself when the item has no manifest
     */
    async loadContentManifest(contentId) {
        // Items of a private folder opened in this tab
        let item = Object.keys(sessionStorage)
            .filter(key => key.startsWith('folderItems:'))
            .flatMap(key => JSON.parse(sessionStorage.getItem(key)))
            .find(entry => entry.id === contentId);

        for (const table of ['content_public', 'content_public_series', 'content_series', 'vault_content']) {
            if (item) break;
            const { data, error } = await this.client.from(table).select('id, url').eq('id', contentId).maybeSingle();
            if (error) throw error;
            item = data;
        }
        if (!item || !item.url) throw new Error('Content not found');

        await this.incrementViewCount(item.id);

        if (!/\.json($|\?)/i.test(item.url)) {
            window.location.replace(item.url);
            return null;
        }
        const response = await fetch(item.url);
        if (!response.ok) throw new Error('Manifest not found: HTTP ' + response.status);
        return response.json();
    }

    /**
     * Update last page for PDF
     */
    async updateLastPage(contentId, pageNum) {
        const { error } = await this.client
            .rpc('update_last_page', { content_uuid: contentId, page_num: pageNum });
        
        if (error) console.error('Failed to update last page:', error);
    }

    /**
     * Get popular content
     */
    async getPopularContent(limit = 10) {
        const { data, error } = await this.client
            .from('popular_content')
            .select('*')
            .limit(limit);
        
        if (error) throw error;
        return data || [];
    }

    /**
     * Get content stats
     */
    async getContentStats(contentId) {
        const { data: content } = await this.getContent(contentId);
        
        const { data: interactions, error } = await this.client
            .from('user_interactions')
            .select('*')
            .eq('content_id', contentId)
            .order('created_at', { ascending: false });
        
        if (error) throw error;
        
        return {
            content,
            totalViews: content.view_count,
            lastViewed: content.last_viewed_at,
            interactions: interactions || []
        };
    }

    // ==================== SEARCH OPERATIONS ====================

    /**
     * Search content across all folders
     */
    async searchContent(query) {
        const { data, error } = await this.client
            .from('content_with_folder')
            .select('*')
            .or(`title.ilike.%${query}%,description.ilike.%${query}%`)
            .order('view_count', { ascending: false });
        
        if (error) throw error;
        return data || [];
    }

    /**
     * Get content by type
     */
    async getContentByType(type) {
        const { data, error } = await this.client
            .from('content_with_folder')
            .select('*')
            .eq('type', type)
            .order('created_at', { ascending: false });
        
        if (error) throw error;
        return data || [];
    }

    // ==================== BULK OPERATIONS ====================

    /**
     * Bulk create content
     */
    async bulkCreateContent(contentArray, folderId) {
        const tableName = await this.getContentTable(folderId);
        
        const { data, error } = await this.client
            .from(tableName)
            .insert(contentArray)
            .select();
        
        if (error) throw error;
        return data;
    }

    /**
     * Export all data (for backup)
     */
    async exportAllData() {
        const folders = await this.getFolders();
        const allContent = [];
        
        for (const folder of folders) {
            const content = await this.getContentByFolder(folder.id);
            allContent.push(...content);
        }
        
        return {
            folders,
            content: allContent,
            exportedAt: new Date().toISOString()
        };
    }

    /**
     * Get database statistics
     */
    async getStats() {
        const { data: folderCount } = await this.client
            .from('folders')
            .select('count');
        
        const { data: publicCount } = await this.client
            .from('content_public')
            .select('count');
        
        const { data: privateCount } = await this.client
            .from('content_private')
            .select('count');
        
        const totalPublicContent = publicCount?.[0]?.count || 0;
        const totalPrivateContent = privateCount?.[0]?.count || 0;
        let totalViews = 0;
        for (const table of ['content_public', 'content_private', 'content_public_series', 'content_series', 'vault_content']) {
            const { data: rows } = await this.client.from(table).select('view_count');
            totalViews += rows?.reduce((sum, item) => sum + (item.view_count || 0), 0) || 0;
        }

        return {
            totalFolders: folderCount?.[0]?.count || 0,
            totalContent: totalPublicContent + totalPrivateContent,
            totalViews
        };
    }

    // ==================== COMMENTS OPERATIONS ====================
    
    /**
     * Get comments for a specific content item
     */
    async getComments(contentId, contentTable = 'public') {
        if (!this.client) throw new Error('Supabase client not initialized');
        
        const { data, error } = await this.client
            .from('comments')
            .select('id, content_id, content_table, author_name, comment_text, is_approved, created_at, updated_at')
            .eq('content_id', contentId)
            .eq('content_table', contentTable)
            // Remove is_approved filter to show all comments immediately
            .order('created_at', { ascending: false });
        
        if (error) throw error;
        return data || [];
    }
    
    /**
     * Add a new comment (requires approval)
     */
    async addComment(contentId, contentTable, authorName, commentText, authorEmail = null) {
        if (!this.client) throw new Error('Supabase client not initialized');
        
        const { data, error } = await this.client
            .from('comments')
            .insert({
                content_id: contentId,
                content_table: contentTable,
                author_name: authorName,
                author_email: authorEmail,
                comment_text: commentText,
                is_approved: true // Auto-approve comments to appear immediately
            })
            .select('id, content_id, content_table, author_name, comment_text, is_approved, created_at, updated_at') // author_email is never read back to the public
            .single();
        
        if (error) throw error;
        return data;
    }
    
    /**
     * Get comment count for content
     */
    async getCommentCount(contentId, contentTable = 'public') {
        if (!this.client) throw new Error('Supabase client not initialized');
        
        const { count, error } = await this.client
            .from('comments')
            .select('id', { count: 'exact', head: true })
            .eq('content_id', contentId)
            .eq('content_table', contentTable)
            // Remove is_approved filter to count all comments
        
        if (error) throw error;
        return count || 0;
    }
    
    /**
     * Get all comments (for admin panel)
     */
    async getAllComments(includeUnapproved = true) {
        if (!this.client) throw new Error('Supabase client not initialized');
        
        let query = this.client
            .from('comments')
            .select('*')
            .order('created_at', { ascending: false });
        
        if (!includeUnapproved) {
            query = query.eq('is_approved', true);
        }
        
        const { data, error } = await query;
        if (error) throw error;
        return data || [];
    }
    
    /**
     * Approve a comment (admin only)
     */
    async approveComment(commentId) {
        if (!this.client) throw new Error('Supabase client not initialized');
        
        const { data, error } = await this.client
            .from('comments')
            .update({ is_approved: true })
            .eq('id', commentId)
            .select()
            .single();
        
        if (error) throw error;
        return data;
    }
    
    /**
     * Delete a comment (admin only)
     */
    async deleteComment(commentId) {
        if (!this.client) throw new Error('Supabase client not initialized');
        
        const { error } = await this.client
            .from('comments')
            .delete()
            .eq('id', commentId);
        
        if (error) throw error;
        return true;
    }
}

// Create global instance
const supabaseClient = new SupabaseClient();

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { SupabaseClient, supabaseClient };
}
